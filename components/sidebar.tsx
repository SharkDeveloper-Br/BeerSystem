'use client';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';
import { cn } from '@/lib/utils';
import {
  Beer, LayoutDashboard, ShoppingCart, Package, FolderOpen,
  Users, History, ArrowDownUp, LogOut, Menu, X, ChevronLeft, Layers, Store,
  Calculator
} from 'lucide-react';
import { Button } from '@/components/ui/button';

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
  roles: string[];
}

const navItems: NavItem[] = [
  { href: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-5 h-5" />, roles: ['DONO', 'ADEGA'] },
  { href: '/vendas', label: 'Lançar Venda', icon: <ShoppingCart className="w-5 h-5" />, roles: ['DONO', 'ADEGA', 'FUNCIONARIO'] },
  { href: '/caixa', label: 'Caixa', icon: <Calculator className="w-5 h-5" />, roles: ['DONO', 'ADEGA', 'FUNCIONARIO'] },
  { href: '/estoque', label: 'Gestão de Estoque', icon: <ArrowDownUp className="w-5 h-5" />, roles: ['DONO', 'ADEGA'] },
  { href: '/produtos', label: 'Produtos', icon: <Package className="w-5 h-5" />, roles: ['DONO', 'ADEGA'] },
  { href: '/combos', label: 'Combos', icon: <Layers className="w-5 h-5" />, roles: ['DONO', 'ADEGA'] },
  { href: '/categorias', label: 'Categorias', icon: <FolderOpen className="w-5 h-5" />, roles: ['DONO', 'ADEGA'] },
  { href: '/adegas', label: 'Adegas', icon: <Store className="w-5 h-5" />, roles: ['DONO'] },
  { href: '/usuarios', label: 'Usuários', icon: <Users className="w-5 h-5" />, roles: ['DONO', 'ADEGA'] },
  { href: '/movimentacoes', label: 'Histórico', icon: <History className="w-5 h-5" />, roles: ['DONO', 'ADEGA', 'FUNCIONARIO'] },
];

export function Sidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname() ?? '';
  const { data: session } = useSession() || {};
  const papel = (session?.user as any)?.papel ?? '';
  const nome = (session?.user as any)?.nome ?? (session?.user as any)?.name ?? '';

  const filteredItems = navItems.filter((item: NavItem) => item?.roles?.includes(papel));

  const papelLabel: Record<string, string> = {
    DONO: 'Dono',
    ADEGA: 'Adega',
    FUNCIONARIO: 'Funcionário',
  };

  const sidebarContent = (
    <>
      <div className="flex items-center gap-3 px-4 py-5 border-b border-border">
        <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-primary/10 shrink-0">
          <Beer className="w-5 h-5 text-primary" />
        </div>
        {!collapsed && (
          <div className="overflow-hidden">
            <h2 className="font-display font-bold text-sm truncate">Beer System</h2>
            <p className="text-xs text-muted-foreground truncate">{papelLabel[papel] ?? papel}</p>
          </div>
        )}
      </div>
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {filteredItems.map((item: NavItem) => {
          const isActive = pathname === item?.href || pathname?.startsWith(item?.href + '/');
          return (
            <Link
              key={item?.href}
              href={item?.href ?? '#'}
              onClick={() => setMobileOpen(false)}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all',
                isActive
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground'
              )}
            >
              {item?.icon}
              {!collapsed && <span className="truncate">{item?.label}</span>}
            </Link>
          );
        })}
      </nav>
      <div className="px-3 py-4 border-t border-border">
        {!collapsed && (
          <div className="px-3 mb-3">
            <p className="text-sm font-medium truncate">{nome}</p>
            <p className="text-xs text-muted-foreground truncate">{session?.user?.email ?? ''}</p>
          </div>
        )}
        <button
          onClick={() => signOut({ callbackUrl: '/login' })}
          className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-all w-full"
        >
          <LogOut className="w-5 h-5" />
          {!collapsed && <span>Sair</span>}
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile hamburger */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-50 flex items-center h-14 px-4 bg-card border-b border-border">
        <Button variant="ghost" size="icon" onClick={() => setMobileOpen(true)}>
          <Menu className="w-5 h-5" />
        </Button>
        <div className="flex items-center gap-2 ml-3">
          <Beer className="w-5 h-5 text-primary" />
          <span className="font-display font-bold text-sm">Beer System</span>
        </div>
      </div>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <div className="absolute left-0 top-0 bottom-0 w-64 bg-card flex flex-col">
            <div className="flex justify-end p-2">
              <Button variant="ghost" size="icon" onClick={() => setMobileOpen(false)}>
                <X className="w-5 h-5" />
              </Button>
            </div>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Desktop sidebar */}
      <div className={cn(
        'hidden lg:flex flex-col h-screen bg-card border-r border-border transition-all duration-300 shrink-0',
        collapsed ? 'w-[72px]' : 'w-64'
      )}>
        {sidebarContent}
        <div className="px-3 pb-3">
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="flex items-center justify-center w-full p-2 rounded-lg text-muted-foreground hover:bg-accent transition-colors"
          >
            <ChevronLeft className={cn('w-4 h-4 transition-transform', collapsed && 'rotate-180')} />
          </button>
        </div>
      </div>
    </>
  );
}
