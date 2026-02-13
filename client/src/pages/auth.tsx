import { useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Sparkles, Loader2 } from "lucide-react";
import { motion } from "framer-motion";

export default function AuthPage() {
  const { user, isLoading } = useAuth();
  const [_, setLocation] = useLocation();

  useEffect(() => {
    if (user) {
      setLocation("/");
    }
  }, [user, setLocation]);

  const handleLogin = () => {
    window.location.href = "/api/login";
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FDFCF8]">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FDFCF8] p-4">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/10 via-background to-background" />
      
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5 }}
      >
        <Card className="w-full max-w-md border-border/50 shadow-xl shadow-black/5 backdrop-blur-sm bg-white/80">
          <CardHeader className="space-y-4 text-center pb-8">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Sparkles className="h-7 w-7" />
            </div>
            <div className="space-y-2">
              <CardTitle className="font-display text-3xl font-semibold tracking-tight">Welcome Back</CardTitle>
              <CardDescription className="text-base">
                Sign in to continue your journey of self-discovery
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 pb-8">
            <Button 
              size="lg" 
              className="w-full rounded-xl text-base h-12 bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20"
              onClick={handleLogin}
            >
              Continue with Replit
            </Button>
            
            <p className="px-8 text-center text-xs text-muted-foreground">
              By clicking continue, you agree to our Terms of Service and Privacy Policy.
            </p>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
