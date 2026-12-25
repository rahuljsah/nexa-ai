import { Menu, PanelLeft, Settings, SquarePen } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { ModelSelector } from '../ModelSelector/ModelSelector.jsx';

export function ChatHeader({
  sidebarOpen,
  onToggleDesktopSidebar,
  onOpenMobileDrawer,
  onNewChat,
}) {
  const { hasAnyApiKey, openSettings } = useApp();

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-bg px-3 sm:px-4">
      <div className="flex min-w-0 items-center gap-2">
        {/* Mobile drawer toggle */}
        <button
          type="button"
          onClick={onOpenMobileDrawer}
          aria-label="Open conversation sidebar"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg md:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Desktop sidebar expand toggle when collapsed */}
        {!sidebarOpen && (
          <div className="hidden items-center gap-1 md:flex">
            <button
              type="button"
              onClick={onToggleDesktopSidebar}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onNewChat}
              aria-label="New chat"
              title="New chat"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg"
            >
              <SquarePen className="h-4 w-4" />
            </button>
          </div>
        )}

        <ModelSelector />
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => openSettings(hasAnyApiKey ? 'general' : 'api')}
          aria-label="Open settings"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg"
        >
          <span
            className={`h-2 w-2 rounded-full ${
              hasAnyApiKey ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
            aria-hidden="true"
          />
          <Settings className="h-4 w-4" />
          <span className="hidden sm:inline">{hasAnyApiKey ? 'API Ready' : 'Connect Key'}</span>
        </button>
      </div>
    </header>
  );
}
