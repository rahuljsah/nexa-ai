import {
  Check,
  Github,
  MessageSquare,
  Moon,
  PanelLeftClose,
  Pencil,
  Search,
  Settings,
  SquarePen,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { APP_NAME, GITHUB_REPO_URL } from '../../utils/constants.js';
import { groupConversationsByDate } from '../../utils/date.js';
import { ConfirmDialog } from '../Common/ConfirmDialog.jsx';
import { NexaLogo } from '../Common/NexaLogo.jsx';

function SidebarContent({
  onSelectConversation,
  onNewChat,
  onCloseSidebar,
  isMobile = false,
}) {
  const {
    conversations,
    activeConversationId,
    renameConversation,
    deleteConversation,
    openSettings,
    effectiveTheme,
    toggleTheme,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const editInputRef = useRef(null);

  useEffect(() => {
    if (editingId && editInputRef.current) {
      editInputRef.current.focus();
      editInputRef.current.select();
    }
  }, [editingId]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (conv) =>
        conv.title.toLowerCase().includes(q) ||
        conv.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [conversations, searchQuery]);

  const groups = useMemo(
    () => groupConversationsByDate(filteredConversations),
    [filteredConversations]
  );

  const startRename = (conv, event) => {
    event.stopPropagation();
    setEditingId(conv.id);
    setEditTitle(conv.title);
  };

  const commitRename = () => {
    if (editingId && editTitle.trim()) {
      renameConversation(editingId, editTitle.trim());
    }
    setEditingId(null);
    setEditTitle('');
  };

  const handleRenameKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (event.isComposing || event.keyCode === 229) return;
      commitRename();
    } else if (event.key === 'Escape') {
      setEditingId(null);
      setEditTitle('');
    }
  };

  return (
    <div className="flex h-full flex-col bg-surface text-fg">
      {/* Brand header */}
      <div className="flex h-14 shrink-0 items-center justify-between px-3">
        <div className="flex items-center gap-2.5 pl-1">
          <NexaLogo size={26} />
          <span className="text-sm font-semibold tracking-tight">{APP_NAME}</span>
        </div>
        <button
          type="button"
          onClick={onCloseSidebar}
          aria-label={isMobile ? 'Close navigation drawer' : 'Collapse sidebar'}
          title={isMobile ? 'Close menu' : 'Collapse sidebar'}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg"
        >
          {isMobile ? <X className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
      </div>

      {/* New Chat & Search */}
      <div className="space-y-2 px-3 pb-2">
        <button
          type="button"
          onClick={() => {
            onNewChat?.();
            if (isMobile) onCloseSidebar?.();
          }}
          className="flex w-full items-center gap-2 rounded-xl border border-border bg-bg px-3 py-2 text-sm font-medium text-fg transition-colors hover:bg-surface-hover"
        >
          <SquarePen className="h-4 w-4 text-accent" />
          <span>New chat</span>
        </button>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-subtle" />
          <label htmlFor={isMobile ? 'mobile-search-chats' : 'search-chats'} className="sr-only">
            Search conversations
          </label>
          <input
            id={isMobile ? 'mobile-search-chats' : 'search-chats'}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations…"
            className="w-full rounded-lg border border-transparent bg-surface-hover/70 py-1.5 pl-8 pr-3 text-xs text-fg placeholder:text-fg-subtle focus:border-border focus:bg-bg focus:outline-none"
          />
        </div>
      </div>

      {/* Conversation History grouped by date */}
      <nav aria-label="Conversation history" className="nexa-scroll min-h-0 flex-1 overflow-y-auto px-2 py-1">
        {groups.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-fg-subtle">
            {searchQuery.trim()
              ? 'No matching conversations.'
              : 'Your recent chats will appear here.'}
          </div>
        ) : (
          groups.map((group) => (
            <div key={group.label} className="mb-3">
              <h2 className="px-2.5 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wider text-fg-subtle">
                {group.label}
              </h2>
              <ul className="space-y-0.5">
                {group.items.map((conv) => {
                  const isActive = conv.id === activeConversationId;
                  const isEditing = editingId === conv.id;

                  return (
                    <li key={conv.id} className="group relative">
                      {isEditing ? (
                        <div className="flex items-center gap-1 rounded-lg bg-surface-hover px-2 py-1.5">
                          <label htmlFor={`rename-${conv.id}`} className="sr-only">
                            Rename conversation
                          </label>
                          <input
                            id={`rename-${conv.id}`}
                            ref={editInputRef}
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            onKeyDown={handleRenameKeyDown}
                            onBlur={commitRename}
                            className="min-w-0 flex-1 bg-transparent text-xs text-fg focus:outline-none"
                          />
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={commitRename}
                            aria-label="Save title"
                            className="rounded p-1 text-emerald-600 hover:bg-bg dark:text-emerald-400"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div
                          className={`flex items-center rounded-lg transition-colors ${
                            isActive
                              ? 'bg-surface-hover text-fg font-medium'
                              : 'text-fg-muted hover:bg-surface-hover/70 hover:text-fg'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onSelectConversation?.(conv.id);
                              if (isMobile) onCloseSidebar?.();
                            }}
                            className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-2 text-left text-xs"
                          >
                            <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-70" />
                            <span className="truncate">{conv.title}</span>
                          </button>
                          <div className="flex shrink-0 items-center pr-1 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
                            <button
                              type="button"
                              onClick={(e) => startRename(conv, e)}
                              aria-label={`Rename ${conv.title}`}
                              title="Rename"
                              className="rounded p-1 text-fg-subtle hover:bg-bg hover:text-fg"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPendingDelete(conv);
                              }}
                              aria-label={`Delete ${conv.title}`}
                              title="Delete"
                              className="rounded p-1 text-fg-subtle hover:bg-bg hover:text-red-500"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </nav>

      {/* Footer actions */}
      <div className="shrink-0 space-y-0.5 border-t border-border p-2">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={effectiveTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg"
        >
          {effectiveTheme === 'dark' ? (
            <>
              <Sun className="h-4 w-4 shrink-0" />
              <span>Light theme</span>
            </>
          ) : (
            <>
              <Moon className="h-4 w-4 shrink-0" />
              <span>Dark theme</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            openSettings('general');
            if (isMobile) onCloseSidebar?.();
          }}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg"
        >
          <Settings className="h-4 w-4 shrink-0" />
          <span>Settings</span>
        </button>

        <a
          href={GITHUB_REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg"
        >
          <Github className="h-4 w-4 shrink-0" />
          <span>GitHub</span>
        </a>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete conversation?"
        description={
          pendingDelete
            ? `“${pendingDelete.title}” will be permanently removed from your browser storage.`
            : ''
        }
        confirmLabel="Delete"
        destructive
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            deleteConversation(pendingDelete.id);
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
}

export function Sidebar({
  desktopOpen,
  mobileOpen,
  onCloseDesktop,
  onCloseMobile,
  onSelectConversation,
  onNewChat,
}) {
  const drawerRef = useRef(null);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    if (mobileOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [mobileOpen]);

  const handleDrawerClick = (event) => {
    if (event.target === drawerRef.current) {
      onCloseMobile?.();
    }
  };

  const handleDrawerClose = (event) => {
    if (event.target === drawerRef.current) {
      onCloseMobile?.();
    }
  };

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-border transition-[width] duration-200 ease-out md:block ${
          desktopOpen ? 'w-[272px]' : 'w-0 overflow-hidden border-r-0'
        }`}
        aria-hidden={!desktopOpen}
      >
        {desktopOpen && (
          <div className="h-full w-[272px]">
            <SidebarContent
              onSelectConversation={onSelectConversation}
              onNewChat={onNewChat}
              onCloseSidebar={onCloseDesktop}
            />
          </div>
        )}
      </aside>

      {/* Mobile slide-out drawer via native modal <dialog> */}
      <dialog
        ref={drawerRef}
        aria-label="Conversation history drawer"
        closedby="any"
        onClose={handleDrawerClose}
        onClick={handleDrawerClick}
        className="fixed inset-0 m-0 h-dvh max-h-none w-[min(20rem,84vw)] max-w-none border-0 border-r border-border bg-surface p-0 shadow-2xl md:hidden"
      >
        <div className="h-full w-full">
          <SidebarContent
            isMobile
            onSelectConversation={onSelectConversation}
            onNewChat={onNewChat}
            onCloseSidebar={onCloseMobile}
          />
        </div>
      </dialog>
    </>
  );
}
