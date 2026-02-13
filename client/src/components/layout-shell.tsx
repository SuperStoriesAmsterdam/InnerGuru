import { ReactNode, useState } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useConversations, useCreateConversation, useDeleteConversation } from "@/hooks/use-conversations";
import { Button } from "@/components/ui/button";
import { 
  Menu, 
  Plus, 
  MessageSquare, 
  Sparkles, 
  LogOut, 
  Trash2,
  X 
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";

export default function LayoutShell({ children }: { children: ReactNode }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [location, setLocation] = useLocation();
  const { user, logout } = useAuth();
  const { data: conversations, isLoading } = useConversations();
  const createMutation = useCreateConversation();
  const deleteMutation = useDeleteConversation();

  const handleCreateNew = () => {
    createMutation.mutate("New Chat", {
      onSuccess: (data) => {
        setLocation(`/chat/${data.id}`);
        setIsSidebarOpen(false);
      }
    });
  };

  const handleDelete = (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    e.preventDefault();
    if (confirm("Are you sure you want to delete this conversation?")) {
      deleteMutation.mutate(id);
      if (location === `/chat/${id}`) {
        setLocation("/");
      }
    }
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background text-foreground font-sans">
      {/* Mobile Sidebar Overlay */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 z-40 bg-black/20 backdrop-blur-sm lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <motion.aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-secondary/50 border-r border-border backdrop-blur-xl transition-all duration-300 lg:relative lg:translate-x-0",
          isSidebarOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full lg:translate-x-0"
        )}
      >
        {/* Sidebar Header */}
        <div className="flex h-16 items-center justify-between px-6 border-b border-border/40">
          <Link href="/" className="flex items-center gap-2 font-display text-xl font-semibold text-primary">
            <Sparkles className="h-5 w-5" />
            <span>Inner Guru</span>
          </Link>
          <button 
            onClick={() => setIsSidebarOpen(false)}
            className="rounded-full p-2 hover:bg-black/5 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* New Chat Button */}
        <div className="p-4">
          <Button 
            onClick={handleCreateNew} 
            disabled={createMutation.isPending}
            className="w-full justify-start gap-2 rounded-xl bg-primary text-primary-foreground shadow-md hover:shadow-lg transition-all"
            size="lg"
          >
            <Plus className="h-5 w-5" />
            {createMutation.isPending ? "Creating..." : "New Reflection"}
          </Button>
        </div>

        {/* Conversation List */}
        <div className="flex-1 overflow-y-auto px-4 custom-scrollbar">
          <div className="space-y-1 py-2">
            <h3 className="mb-2 px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Recent</h3>
            {isLoading ? (
              <div className="space-y-2 px-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-10 w-full animate-pulse rounded-lg bg-muted/50" />
                ))}
              </div>
            ) : conversations?.length === 0 ? (
              <div className="px-2 text-sm text-muted-foreground italic">No conversations yet.</div>
            ) : (
              conversations?.map((chat) => (
                <div key={chat.id} className="group relative flex items-center">
                  <Link 
                    href={`/chat/${chat.id}`}
                    onClick={() => setIsSidebarOpen(false)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                      location === `/chat/${chat.id}` 
                        ? "bg-white shadow-sm font-medium text-foreground" 
                        : "text-muted-foreground hover:bg-black/5 hover:text-foreground"
                    )}
                  >
                    <MessageSquare className="h-4 w-4 shrink-0 opacity-70" />
                    <span className="truncate">{chat.title || "New Conversation"}</span>
                  </Link>
                  <button
                    onClick={(e) => handleDelete(e, chat.id)}
                    className="absolute right-2 hidden rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive group-hover:block"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* User Footer */}
        <div className="border-t border-border/40 p-4">
          <div className="flex items-center justify-between rounded-xl bg-white/50 p-3 shadow-sm border border-border/50">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary font-bold">
                {user?.username?.[0]?.toUpperCase() || "U"}
              </div>
              <div className="flex flex-col truncate">
                <span className="truncate text-sm font-medium">{user?.username}</span>
                <span className="truncate text-xs text-muted-foreground">Free Plan</span>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => logout()}
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </motion.aside>

      {/* Main Content */}
      <main className="flex flex-1 flex-col overflow-hidden bg-background">
        {/* Mobile Header */}
        <header className="flex h-16 items-center px-4 lg:hidden border-b border-border/40">
          <button 
            onClick={() => setIsSidebarOpen(true)}
            className="mr-4 rounded-full p-2 hover:bg-secondary text-foreground"
          >
            <Menu className="h-6 w-6" />
          </button>
          <span className="font-display text-lg font-semibold text-primary">Inner Guru</span>
        </header>

        <div className="flex-1 overflow-hidden relative">
          {children}
        </div>
      </main>
    </div>
  );
}
