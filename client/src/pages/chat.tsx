import { useEffect, useRef, useState } from "react";
import { useParams } from "wouter";
import ReactMarkdown from "react-markdown";
import { useMessages, useSendMessage } from "@/hooks/use-messages";
import { useConversation } from "@/hooks/use-conversations";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Send, Sparkles, User as UserIcon, Bot, ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";

export default function ChatPage() {
  const { id } = useParams<{ id: string }>();
  const conversationId = parseInt(id || "0");
  
  const { data: messages, isLoading: messagesLoading } = useMessages(conversationId);
  const { data: conversation } = useConversation(conversationId);
  const sendMessage = useSendMessage();
  
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || sendMessage.isPending) return;

    sendMessage.mutate(
      { conversationId, content: input },
      {
        onSuccess: () => setInput(""),
      }
    );
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  if (messagesLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-background/50">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary/50" />
          <p className="text-sm text-muted-foreground animate-pulse">Loading reflection...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col relative">
      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 md:p-6 lg:p-8 pb-32">
        <div className="mx-auto max-w-3xl space-y-8">
          
          {/* Welcome State for New Chat */}
          {(!messages || messages.length === 0) && (
            <div className="mt-20 flex flex-col items-center text-center">
              <div className="mb-6 rounded-3xl bg-primary/5 p-8">
                <Sparkles className="h-12 w-12 text-primary" />
              </div>
              <h2 className="mb-3 font-display text-2xl font-semibold">
                {conversation?.title || "Quiet Your Mind"}
              </h2>
              <p className="max-w-md text-muted-foreground">
                I'm here to listen and help you reflect. What's on your mind today?
              </p>
              
              <div className="mt-8 grid w-full max-w-2xl grid-cols-1 gap-3 sm:grid-cols-2">
                {["I'm feeling anxious about...", "Help me understand why...", "I want to be more mindful of...", "Let's reflect on my day"].map((starter) => (
                  <button
                    key={starter}
                    onClick={() => {
                      setInput(starter);
                      // Optional: auto-focus textarea
                    }}
                    className="rounded-xl border border-border bg-white px-4 py-3 text-left text-sm text-muted-foreground transition-all hover:border-primary/50 hover:bg-primary/5 hover:text-primary"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Message History */}
          <AnimatePresence initial={false}>
            {messages?.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
                className={cn(
                  "flex w-full gap-4",
                  msg.role === "user" ? "justify-end" : "justify-start"
                )}
              >
                {/* Avatar for Assistant */}
                {msg.role === "assistant" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-white shadow-sm mt-1">
                    <Sparkles className="h-4 w-4" />
                  </div>
                )}

                <div
                  className={cn(
                    "relative max-w-[85%] rounded-2xl px-5 py-3.5 text-sm md:max-w-[75%] md:text-base leading-relaxed shadow-sm",
                    msg.role === "user"
                      ? "bg-primary text-primary-foreground rounded-tr-sm"
                      : "bg-white border border-border text-foreground rounded-tl-sm"
                  )}
                >
                  <ReactMarkdown 
                    className="prose prose-sm max-w-none dark:prose-invert prose-p:leading-relaxed prose-pre:bg-black/5 prose-pre:p-3 prose-pre:rounded-lg"
                  >
                    {msg.content}
                  </ReactMarkdown>
                </div>

                {/* Avatar for User */}
                {msg.role === "user" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground shadow-sm mt-1">
                    <UserIcon className="h-4 w-4" />
                  </div>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
          
          {/* Loading Indicator for AI Reply */}
          {sendMessage.isPending && (
             <motion.div
               initial={{ opacity: 0, y: 10 }}
               animate={{ opacity: 1, y: 0 }}
               className="flex w-full gap-4 justify-start"
             >
               <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-white shadow-sm">
                 <Sparkles className="h-4 w-4" />
               </div>
               <div className="flex items-center gap-1 rounded-2xl bg-white border border-border px-4 py-3 shadow-sm rounded-tl-sm">
                 <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary/40 [animation-delay:-0.3s]"></span>
                 <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary/40 [animation-delay:-0.15s]"></span>
                 <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary/40"></span>
               </div>
             </motion.div>
          )}

          <div ref={scrollRef} />
        </div>
      </div>

      {/* Input Area - Floating at bottom */}
      <div className="absolute bottom-0 left-0 right-0 p-4 md:p-6 bg-gradient-to-t from-background via-background to-transparent pt-10">
        <div className="mx-auto max-w-3xl relative">
          <div className="relative flex items-end rounded-2xl bg-white shadow-lg shadow-black/5 ring-1 ring-black/5 focus-within:ring-2 focus-within:ring-primary/20 transition-all">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Reflect on your thoughts..."
              className="min-h-[60px] w-full resize-none border-0 bg-transparent px-4 py-4 pr-14 text-base focus-visible:ring-0 placeholder:text-muted-foreground/60"
              rows={1}
            />
            <div className="absolute right-2 bottom-2">
              <Button
                onClick={() => handleSubmit()}
                disabled={!input.trim() || sendMessage.isPending}
                size="icon"
                className={cn(
                  "h-10 w-10 rounded-xl transition-all duration-200",
                  input.trim() 
                    ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:scale-105" 
                    : "bg-muted text-muted-foreground"
                )}
              >
                {sendMessage.isPending ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <ArrowUp className="h-5 w-5" />
                )}
              </Button>
            </div>
          </div>
          <p className="mt-2 text-center text-xs text-muted-foreground/50">
            AI can make mistakes. Please use discretion.
          </p>
        </div>
      </div>
    </div>
  );
}
