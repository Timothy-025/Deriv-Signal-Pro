import { Link, useLocation } from "wouter";
import { Activity, History, Terminal } from "lucide-react";

export default function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

  return (
    <div className="flex h-screen bg-background text-foreground overflow-hidden">
      <aside className="w-16 flex flex-col items-center py-4 border-r bg-sidebar border-sidebar-border shadow-lg z-10">
        <div className="p-2 mb-8 bg-primary/20 rounded-md text-primary shadow-[0_0_10px_rgba(0,255,128,0.2)]">
          <Terminal size={24} />
        </div>
        <nav className="flex flex-col gap-4 flex-1">
          <Link href="/">
            <button className={`p-3 rounded-lg transition-colors ${location === '/' ? 'bg-primary/20 text-primary shadow-[inset_2px_0_0_hsl(var(--primary))]' : 'text-muted-foreground hover:text-foreground hover:bg-muted'}`}>
              <Activity size={24} />
            </button>
          </Link>
          <Link href="/history">
            <button className={`p-3 rounded-lg transition-colors ${location === '/history' ? 'bg-primary/20 text-primary shadow-[inset_2px_0_0_hsl(var(--primary))]' : 'text-muted-foreground hover:text-foreground hover:bg-muted'}`}>
              <History size={24} />
            </button>
          </Link>
        </nav>
      </aside>
      <main className="flex-1 overflow-hidden bg-background">
        {children}
      </main>
    </div>
  );
}
