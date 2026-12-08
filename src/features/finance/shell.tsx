import { Link, useRouterState } from "@tanstack/react-router";
import {
  ArrowRight,
  CheckCheck,
  CircleDot,
  FlaskConical,
  LayoutDashboard,
  List,
  RotateCcw,
  Settings2,
  Wallet,
  Shapes,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Brand } from "./shared";
import { useFinance } from "./context";
const navigation = [
  { to: "/" as const, name: "Panoramica", icon: LayoutDashboard },
  { to: "/conti" as const, name: "Conti", icon: Wallet },
  { to: "/fondi" as const, name: "Salvadanai", icon: Shapes },
  { to: "/movimenti" as const, name: "Movimenti", icon: List },
];
export function FinanceShell({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(false);
  const { reset } = useFinance();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const pageName =
    pathname === "/verifica"
      ? "Verifica saldi"
      : (navigation.find(
          (n) => n.to === pathname || (n.to === "/conti" && pathname.startsWith("/conti/")),
        )?.name ?? "Panoramica");
  return (
    <div className="app-layout">
      <aside className="sidebar">
        <Link to="/" aria-label="Quadra, panoramica">
          <Brand />
        </Link>
        <p className="brand-subtitle">Il tuo denaro, con chiarezza.</p>
        <nav className="nav-list" aria-label="Navigazione principale">
          {navigation.map((item) => (
            <Button key={item.to} variant="nav" asChild>
              <Link to={item.to} activeOptions={{ exact: item.to !== "/conti" }}>
                <item.icon />
                {item.name}
              </Link>
            </Button>
          ))}
        </nav>
        <div className="sidebar-divider" />
        <p className="side-label">Sotto controllo</p>
        <Button variant="nav" asChild>
          <Link to="/verifica">
            <CheckCheck />
            Verifica saldi
          </Link>
        </Button>
        <div className="sidebar-bottom">
          <div className="demo-note">
            <strong>
              <FlaskConical size={12} />
              Spazio dimostrativo
            </strong>
            Nessuna operazione bancaria reale.
          </div>
          <div className="profile">
            <span className="avatar">Q</span>
            <div>
              <strong>Il mio spazio</strong>
              <div className="text-[10px] text-muted-foreground mt-0.5">Spazio personale</div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="ml-auto h-7 w-7"
              aria-label="Impostazioni demo"
              title="Impostazioni demo"
              onClick={() => setSettings(true)}
            >
              <Settings2 size={15} />
            </Button>
          </div>
        </div>
      </aside>
      <div className="main-wrapper">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Il mio spazio</span>
            <ArrowRight size={11} />
            <span className="text-foreground">{pageName}</span>
          </div>
          <Link to="/" aria-label="Quadra, panoramica">
            <Brand mobile />
          </Link>
          <div className="topbar-right">
            <span className="topbar-date text-[11px] text-muted-foreground">
              Giovedì, 26 novembre 2026
            </span>
            <span className="demo-badge">DEMO</span>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Impostazioni demo"
              title="Impostazioni demo"
              onClick={() => setSettings(true)}
            >
              <Settings2 size={16} />
            </Button>
          </div>
        </header>
        <main className="page">
          <Button asChild variant="subtle" className="mb-4">
            <Link to="/spazio">
              Accedi al mio spazio
              <ArrowRight size={14} />
            </Link>
          </Button>
          {children}
        </main>
      </div>
      <nav className="mobile-nav" aria-label="Navigazione mobile">
        {navigation.map((item) => (
          <Button variant="nav" asChild key={item.to}>
            <Link to={item.to} activeOptions={{ exact: item.to !== "/conti" }}>
              <item.icon />
              {item.name}
            </Link>
          </Button>
        ))}
      </nav>
      <Dialog open={settings} onOpenChange={setSettings}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Il tuo spazio demo</DialogTitle>
            <DialogDescription>Dati dimostrativi al 26 novembre 2026.</DialogDescription>
          </DialogHeader>
          <div className="consequence">
            <strong>
              <FlaskConical className="inline mr-1" size={14} />
              Nessuna operazione bancaria reale.
            </strong>
            Le modifiche restano in questa sessione. Ricaricando la pagina, i dati iniziali vengono
            ripristinati.
          </div>
          <Button
            variant="outline"
            onClick={() => {
              reset();
              setSettings(false);
            }}
          >
            <RotateCcw />
            Ripristina dati dimostrativi
          </Button>
          <Button asChild variant="outline">
            <Link to="/verifica" onClick={() => setSettings(false)}>
              <CheckCheck />
              Verifica i saldi
            </Link>
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
