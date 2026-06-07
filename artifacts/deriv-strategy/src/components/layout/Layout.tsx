import { Link, useLocation } from "wouter";
import { Activity, History, Terminal } from "lucide-react";

export default function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

  return (
    <div className="flex h-[100dvh] bg-background text-foreground overflow-hidden">
      {/* Desktop left sidebar */}
      <aside className="hidden md:flex w-16 flex-col items-center py-4 border-r bg-sidebar border-sidebar-border shadow-lg z-10 flex-shrink-0">
        <div className="p-2 mb-8 bg-primary/20 rounded-md text-primary shadow-[0_0_10px_rgba(0,255,128,0.2)]">
          <Terminal size={24} />
        </div>
        <nav className="flex flex-col gap-4 flex-1">
          <Link href="/">
            <button className={`p-3 rounded-lg transition-colors ${location === "/" ? "bg-primary/20 text-primary shadow-[inset_2px_0_0_hsl(var(--primary))]" : "text-muted-foreground hover:text-foreground hover:bg-muted"}`}>
              <Activity size={24} />
            </button>
          </Link>
          <Link href="/history">
            <button className={`p-3 rounded-lg transition-colors ${location === "/history" ? "bg-primary/20 text-primary shadow-[inset_2px_0_0_hsl(var(--primary))]" : "text-muted-foreground hover:text-foreground hover:bg-muted"}`}>
              <History size={24} />
            </button>
          </Link>
        </nav>
      </aside>

      {/* Main content — leaves room for mobile bottom nav */}
      <main className="flex-1 overflow-hidden bg-background flex flex-col pb-16 md:pb-0">
        {children}
      </main>

      {/* Mobile bottom nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-sidebar border-t border-sidebar-border z-50 flex items-center justify-around px-6">
        <Link href="/">
          <button className={`flex flex-col items-center gap-1 py-1 px-4 rounded-lg transition-colors ${location === "/" ? "text-primary" : "text-muted-foreground"}`}>
            <Activity size={22} />
            <span className="text-[10px] font-mono tracking-wider">LIVE</span>
          </button>
        </Link>
        <div className="p-2 bg-primary/20 rounded-md text-primary shadow-[0_0_10px_rgba(0,255,128,0.2)]">
          <Terminal size={20} />
        </div>
        <Link href="/history">
          <button className={`flex flex-col items-center gap-1 py-1 px-4 rounded-lg transition-colors ${location === "/history" ? "text-primary" : "text-muted-foreground"}`}>
            <History size={22} />
            <span className="text-[10px] font-mono tracking-wider">HISTORY</span>
          </button>
        </Link>
      </nav>
    </div>
  );
}
