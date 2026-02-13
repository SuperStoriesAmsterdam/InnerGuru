import { useEffect } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useConversations, useCreateConversation } from "@/hooks/use-conversations";
import { Button } from "@/components/ui/button";
import { Loader2, Sparkles, MessageSquare, Plus } from "lucide-react";
import { motion } from "framer-motion";

export default function HomePage() {
  const { data: conversations, isLoading } = useConversations();
  const createMutation = useCreateConversation();
  const [_, setLocation] = useLocation();

  const handleCreateNew = () => {
    createMutation.mutate("New Reflection", {
      onSuccess: (data) => {
        setLocation(`/chat/${data.id}`);
      }
    });
  };

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary/30" />
      </div>
    );
  }

  // If user has conversations, show the list in a grid
  if (conversations && conversations.length > 0) {
    return (
      <div className="h-full overflow-y-auto p-8">
        <div className="mx-auto max-w-5xl">
          <header className="mb-10 text-center">
            <h1 className="mb-2 font-display text-3xl font-semibold text-foreground">Welcome Back</h1>
            <p className="text-muted-foreground">Continue your journey of reflection.</p>
          </header>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* New Chat Card */}
            <button
              onClick={handleCreateNew}
              disabled={createMutation.isPending}
              className="group flex min-h-[160px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-primary/20 bg-primary/5 p-6 transition-all hover:border-primary/50 hover:bg-primary/10"
            >
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary transition-transform group-hover:scale-110">
                {createMutation.isPending ? (
                  <Loader2 className="h-6 w-6 animate-spin" />
                ) : (
                  <Plus className="h-6 w-6" />
                )}
              </div>
              <span className="font-medium text-primary">New Reflection</span>
            </button>

            {/* Existing Conversations */}
            {conversations.map((chat, i) => (
              <motion.div
                key={chat.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                onClick={() => setLocation(`/chat/${chat.id}`)}
                className="group relative cursor-pointer overflow-hidden rounded-2xl border border-border bg-white p-6 shadow-sm transition-all hover:-translate-y-1 hover:shadow-md"
              >
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-primary">
                  <MessageSquare className="h-5 w-5" />
                </div>
                <h3 className="mb-2 truncate font-display text-lg font-medium text-foreground">
                  {chat.title || "Untitled Reflection"}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {new Date(chat.createdAt).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric'
                  })}
                </p>
                <div className="absolute bottom-0 left-0 h-1 w-full scale-x-0 bg-primary transition-transform duration-300 group-hover:scale-x-100" />
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Empty State - Guide to first chat
  return (
    <div className="flex h-full flex-col items-center justify-center p-6 text-center">
      <div className="mb-8 rounded-full bg-gradient-to-tr from-primary/10 to-accent/20 p-8 shadow-inner">
        <Sparkles className="h-16 w-16 text-primary" />
      </div>
      <h1 className="mb-4 font-display text-4xl font-semibold tracking-tight">Begin Your Journey</h1>
      <p className="mb-8 max-w-md text-lg text-muted-foreground">
        "The journey of a thousand miles begins with a single step."<br/> 
        Start your first reflection with Inner Guru.
      </p>
      <Button 
        size="lg" 
        onClick={handleCreateNew}
        disabled={createMutation.isPending}
        className="h-14 min-w-[200px] rounded-full text-lg shadow-xl shadow-primary/20 hover:shadow-2xl transition-all hover:-translate-y-1"
      >
        {createMutation.isPending ? (
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        ) : (
          <Plus className="mr-2 h-5 w-5" />
        )}
        Start Reflection
      </Button>
    </div>
  );
}
