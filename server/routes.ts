import type { Express, Request, Response } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import { setupAuth } from "./auth"; // Will be created by replit auth blueprint usually, or we implement basic session auth
import session from "express-session";
import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import { promisify } from "util";
import OpenAI from "openai";

const scryptAsync = promisify(scrypt);

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

async function comparePasswords(supplied: string, stored: string) {
  const [hashed, salt] = stored.split(".");
  const hashedBuf = Buffer.from(hashed, "hex");
  const suppliedBuf = (await scryptAsync(supplied, salt, 64)) as Buffer;
  return timingSafeEqual(hashedBuf, suppliedBuf);
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  // Setup Basic Auth (since we are doing manual auth for now to be safe until blueprint applies)
  app.use(
    session({
      secret: process.env.SESSION_SECRET || "secret",
      resave: false,
      saveUninitialized: false,
      cookie: { secure: process.env.NODE_ENV === "production" },
    })
  );
  app.use(passport.initialize());
  app.use(passport.session());

  passport.use(
    new LocalStrategy(async (username, password, done) => {
      try {
        const user = await storage.getUserByUsername(username);
        if (!user) return done(null, false);
        if (await comparePasswords(password, user.password)) {
          return done(null, user);
        } else {
          return done(null, false);
        }
      } catch (err) {
        return done(err);
      }
    })
  );

  passport.serializeUser((user: any, done) => done(null, user.id));
  passport.deserializeUser(async (id: number, done) => {
    try {
      const user = await storage.getUser(id);
      done(null, user);
    } catch (err) {
      done(err);
    }
  });

  // Auth Routes
  app.post(api.auth.register.path, async (req, res) => {
    try {
      const input = api.auth.register.input.parse(req.body);
      const existing = await storage.getUserByUsername(input.username);
      if (existing) {
        return res.status(400).json({ message: "Username already exists" });
      }
      const hashedPassword = await hashPassword(input.password);
      const user = await storage.createUser({ ...input, password: hashedPassword });
      req.login(user, (err) => {
        if (err) throw err;
        res.status(201).json(user);
      });
    } catch (err) {
      res.status(400).json({ message: "Registration failed" });
    }
  });

  app.post(api.auth.login.path, passport.authenticate("local"), (req, res) => {
    res.json(req.user);
  });

  app.post(api.auth.logout.path, (req, res) => {
    req.logout((err) => {
      if (err) return res.status(500).send("Logout failed");
      res.sendStatus(200);
    });
  });

  app.get(api.auth.me.path, (req, res) => {
    if (!req.isAuthenticated()) return res.json(null);
    res.json(req.user);
  });

  // Middleware to check auth
  const requireAuth = (req: Request, res: Response, next: Function) => {
    if (req.isAuthenticated()) return next();
    res.status(401).send("Unauthorized");
  };

  // Conversations
  app.get(api.conversations.list.path, requireAuth, async (req, res) => {
    const conversations = await storage.getConversations((req.user as any).id);
    res.json(conversations);
  });

  app.post(api.conversations.create.path, requireAuth, async (req, res) => {
    const input = api.conversations.create.input.parse(req.body);
    const conversation = await storage.createConversation({
      ...input,
      userId: (req.user as any).id
    });
    // Create initial greeting
    await storage.createMessage({
      conversationId: conversation.id,
      role: "assistant",
      content: "Hello! I am your Inner Guru. How can I support your journey today?"
    });
    res.status(201).json(conversation);
  });

  app.get(api.conversations.get.path, requireAuth, async (req, res) => {
    const conversation = await storage.getConversation(Number(req.params.id));
    if (!conversation || conversation.userId !== (req.user as any).id) {
      return res.status(404).send("Not found");
    }
    res.json(conversation);
  });

  app.delete(api.conversations.delete.path, requireAuth, async (req, res) => {
     const conversation = await storage.getConversation(Number(req.params.id));
    if (!conversation || conversation.userId !== (req.user as any).id) {
      return res.status(404).send("Not found");
    }
    await storage.deleteConversation(conversation.id);
    res.sendStatus(204);
  });

  // Messages
  app.get(api.messages.list.path, requireAuth, async (req, res) => {
    const conversationId = Number(req.params.id);
    const conversation = await storage.getConversation(conversationId);
    if (!conversation || conversation.userId !== (req.user as any).id) {
      return res.status(404).send("Not found");
    }
    const messages = await storage.getMessages(conversationId);
    res.json(messages);
  });

  app.post(api.messages.create.path, requireAuth, async (req, res) => {
    const conversationId = Number(req.params.id);
    const conversation = await storage.getConversation(conversationId);
    if (!conversation || conversation.userId !== (req.user as any).id) {
      return res.status(404).send("Not found");
    }

    const { content } = req.body;
    const userMessage = await storage.createMessage({
      conversationId,
      role: "user",
      content,
    });

    // Get history for context
    const history = await storage.getMessages(conversationId);
    const messages = history.map(m => ({ role: m.role as "user" | "assistant", content: m.content }));

    try {
      const completion = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          { role: "system", content: "You are Inner Guru, a wise, compassionate, and mindfulness-focused AI companion. Your goal is to help the user find clarity, peace, and personal growth. Speak in a calming, supportive tone. Keep responses concise but meaningful." },
          ...messages
        ],
      });

      const aiContent = completion.choices[0].message.content || "I am reflecting on your words...";
      
      const aiMessage = await storage.createMessage({
        conversationId,
        role: "assistant",
        content: aiContent,
      });
      
      // Return the USER message to acknowledge receipt, client will reload or we can return both? 
      // API spec says return created message. Usually we return the AI response in a chat app, or the user message.
      // Let's return the AI message so the client can display it immediately.
      // Actually the route spec says it returns *a* message.
      res.status(201).json(aiMessage);
    } catch (error) {
      console.error("OpenAI Error:", error);
      res.status(500).json({ message: "Failed to generate wisdom" });
    }
  });

  return httpServer;
}
