'use client';

import React, { Suspense } from 'react';
import ShopSidebar from '@/components/shop/sidebar';
import { ShopHeader } from '@/components/shop/shop-header';
import ChatWidget from '@/components/shop/chat-widget';

export default function ChatPage() {
  return (
    <div className="lezzat-shell h-dvh max-h-dvh overflow-hidden">
      <ShopSidebar hideMobileTopbar />

      <main className="flex-1 min-w-0 min-h-0 overflow-hidden flex flex-col bg-[var(--ff-bg)]">
        <ShopHeader flush={false} />

        <div className="flex-1 min-h-0 overflow-hidden p-0 sm:p-4 lg:p-5 flex flex-col">
          <Suspense
            fallback={
              <div className="w-full max-w-[1080px] mx-auto flex-1 h-full rounded-[12px] bg-white border border-[var(--ff-border)] ff-shimmer" />
            }
          >
            <ChatWidget embeddedExpanded />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
