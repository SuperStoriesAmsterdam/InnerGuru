import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { AlertCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export default function NotFound() {
  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[#FDFCF8] p-4">
      <Card className="w-full max-w-md border-border/50 shadow-lg">
        <CardContent className="flex flex-col items-center pt-8 pb-8 text-center">
          <div className="mb-6 rounded-full bg-destructive/10 p-4 text-destructive">
            <AlertCircle className="h-10 w-10" />
          </div>
          <h1 className="mb-2 font-display text-2xl font-bold text-foreground">Page Not Found</h1>
          <p className="mb-8 text-muted-foreground">
            The path you are looking for seems to have wandered off.
          </p>
          <Link href="/">
            <Button className="min-w-[140px] rounded-xl">
              Return Home
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
