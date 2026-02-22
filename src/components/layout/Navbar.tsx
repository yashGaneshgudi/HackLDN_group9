import { Link, useLocation } from "react-router-dom";
import { Home, Heart, Search } from "lucide-react";
import { cn } from "@/lib/utils";

const links = [
  { to: "/", label: "Home", icon: Home },
  { to: "/search", label: "Location Search", icon: Search },
  { to: "/saved", label: "Favourites", icon: Heart },
] as const;

export default function Navbar() {
  const { pathname } = useLocation();

  return (
    <header className="sticky top-0 z-50 border-b bg-background/80 backdrop-blur-md">
      <div className="flex h-14 items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2 shrink-0">
          <img src="/image.png" alt="" className="h-7 w-7 object-contain" aria-hidden />
          <span className="font-sans text-lg font-bold">Lot<span className="text-gradient">Lens</span></span>
        </Link>
        <nav className="flex items-center gap-1 ml-auto">
          {links.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-secondary",
                pathname === to
                  ? "bg-secondary text-foreground"
                  : "text-muted-foreground"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{label}</span>
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
