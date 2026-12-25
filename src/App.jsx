import { lazy, Suspense, useCallback, useState } from 'react';
import { ChatArea } from './components/Chat/ChatArea.jsx';
import { ChatHeader } from './components/Chat/ChatHeader.jsx';
import { Toast } from './components/Common/Toast.jsx';
import { MessageInput } from './components/MessageInput/MessageInput.jsx';
import { Sidebar } from './components/Sidebar/Sidebar.jsx';
import { useApp } from './context/AppContext.jsx';
import { useChatStream } from './hooks/useChatStream.js';

const SettingsModal = lazy(() =>
  import('./components/Settings/SettingsModal.jsx').then((m) => ({ default: m.SettingsModal }))
);

export function App() {
  const {
    startNewChat,
    openConversation,
    isStreaming,
    hasAnyApiKey,
    settingsOpen,
  } = useApp();

  const { sendMessage, stopGeneration, regenerateMessage, editAndResend } = useChatStream();

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [composerValue, setComposerValue] = useState('');

  const handleNewChat = useCallback(() => {
    stopGeneration();
    startNewChat();
    setComposerValue('');
  }, [stopGeneration, startNewChat]);

  const handleSelectConversation = useCallback(
    (id) => {
      if (isStreaming) stopGeneration();
      openConversation(id);
    },
    [isStreaming, stopGeneration, openConversation]
  );

  const handleSubmit = useCallback(
    async (text, options) => {
      const sent = await sendMessage(text, options);
      if (sent) {
        setComposerValue('');
      }
    },
    [sendMessage]
  );

  const handleSelectPrompt = useCallback(
    async (promptText) => {
      if (hasAnyApiKey) {
        await sendMessage(promptText);
      } else {
        setComposerValue(promptText);
      }
    },
    [hasAnyApiKey, sendMessage]
  );

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-bg text-fg">
      <Sidebar
        desktopOpen={sidebarOpen}
        mobileOpen={mobileDrawerOpen}
        onCloseDesktop={() => setSidebarOpen(false)}
        onCloseMobile={() => setMobileDrawerOpen(false)}
        onSelectConversation={handleSelectConversation}
        onNewChat={handleNewChat}
      />

      <main className="flex min-w-0 flex-1 flex-col bg-bg">
        <ChatHeader
          sidebarOpen={sidebarOpen}
          onToggleDesktopSidebar={() => setSidebarOpen((prev) => !prev)}
          onOpenMobileDrawer={() => setMobileDrawerOpen(true)}
          onNewChat={handleNewChat}
        />

        <ChatArea
          onSelectPrompt={handleSelectPrompt}
          onRegenerate={regenerateMessage}
          onEditAndResend={editAndResend}
        />

        <MessageInput
          value={composerValue}
          onChange={setComposerValue}
          onSubmit={handleSubmit}
          onStop={stopGeneration}
          isStreaming={isStreaming}
        />
      </main>

      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal />
        </Suspense>
      )}

      <Toast />
    </div>
  );
}

export default App;
