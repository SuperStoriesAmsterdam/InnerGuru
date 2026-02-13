import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";
import { Sparkles, Brain, Heart, ArrowRight } from "lucide-react";

export default function Landing() {
  return (
    <div className="min-h-screen bg-[#FDFCF8] text-foreground font-sans selection:bg-primary/20">
      {/* Navigation */}
      <nav className="fixed top-0 z-50 w-full border-b border-black/5 bg-white/60 backdrop-blur-md">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-primary p-1.5 text-white">
              <Sparkles className="h-5 w-5" />
            </div>
            <span className="font-display text-xl font-bold tracking-tight text-primary">Inner Guru</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/auth">
              <Button variant="ghost" className="hidden sm:inline-flex text-base font-medium text-muted-foreground hover:text-foreground">
                Sign in
              </Button>
            </Link>
            <Link href="/auth">
              <Button className="rounded-full bg-primary px-6 text-base shadow-lg shadow-primary/20 transition-transform hover:-translate-y-0.5 hover:shadow-xl">
                Get Started
              </Button>
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative pt-32 pb-20 lg:pt-48 lg:pb-32 overflow-hidden">
        {/* Background Gradients */}
        <div className="absolute top-0 left-1/2 -z-10 h-[800px] w-[800px] -translate-x-1/2 rounded-full bg-gradient-to-b from-primary/5 to-transparent blur-3xl" />
        <div className="absolute top-20 right-0 -z-10 h-[600px] w-[600px] translate-x-1/3 rounded-full bg-gradient-to-br from-accent/20 to-transparent blur-3xl opacity-60" />

        <div className="mx-auto max-w-7xl px-6 text-center lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="mx-auto mb-8 flex w-fit items-center gap-2 rounded-full border border-primary/10 bg-white/50 px-4 py-1.5 text-sm font-medium text-primary shadow-sm backdrop-blur-sm">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75"></span>
                <span className="relative inline-flex h-2 w-2 rounded-full bg-primary"></span>
              </span>
              Your personal AI companion for mindfulness
            </div>
            
            <h1 className="mx-auto max-w-4xl font-display text-5xl font-semibold tracking-tight text-slate-900 sm:text-7xl">
              Find clarity and peace with your <span className="text-primary italic">Inner Guru</span>
            </h1>
            
            <p className="mx-auto mt-8 max-w-2xl text-lg leading-8 text-muted-foreground">
              A calm space to reflect, grow, and navigate life's complexities. 
              Powered by advanced AI to guide you towards better mental clarity and emotional balance.
            </p>
            
            <div className="mt-10 flex items-center justify-center gap-x-6">
              <Link href="/auth">
                <Button size="lg" className="h-14 rounded-full px-8 text-lg shadow-xl shadow-primary/20 hover:shadow-2xl transition-all hover:-translate-y-1">
                  Start Your Journey
                  <ArrowRight className="ml-2 h-5 w-5" />
                </Button>
              </Link>
            </div>
          </motion.div>

          {/* Feature Cards */}
          <motion.div 
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.2 }}
            className="mx-auto mt-24 grid max-w-5xl grid-cols-1 gap-8 sm:grid-cols-3"
          >
            {[
              {
                icon: Brain,
                title: "Thoughtful Reflection",
                desc: "Deep conversations that help you process emotions and thoughts clearly."
              },
              {
                icon: Heart,
                title: "Emotional Support",
                desc: "A judgment-free zone to express yourself and feel heard anytime."
              },
              {
                icon: Sparkles,
                title: "Growth Mindset",
                desc: "Daily guidance to cultivate mindfulness and personal development."
              }
            ].map((feature, i) => (
              <div key={i} className="group relative rounded-3xl border border-black/5 bg-white p-8 shadow-sm transition-all hover:shadow-md hover:-translate-y-1">
                <div className="mb-6 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-secondary text-primary transition-colors group-hover:bg-primary group-hover:text-white">
                  <feature.icon className="h-6 w-6" />
                </div>
                <h3 className="mb-3 font-display text-xl font-semibold text-slate-900">{feature.title}</h3>
                <p className="text-muted-foreground">{feature.desc}</p>
              </div>
            ))}
          </motion.div>
        </div>
      </section>
      
      {/* Footer */}
      <footer className="border-t border-black/5 bg-white/50 py-12">
        <div className="mx-auto max-w-7xl px-6 text-center text-sm text-muted-foreground lg:px-8">
          <p>&copy; {new Date().getFullYear()} Inner Guru. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
