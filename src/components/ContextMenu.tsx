import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface ContextMenuItem {
  id: string;
  label: string;
  icon?: React.FC<{ className?: string }>;
  danger?: boolean;
  disabled?: boolean;
  dividerAbove?: boolean;
  shortcut?: string;
  active?: boolean;
  onSelect: () => void;
}

interface ContextMenuProps {
  x: number;
  y: number;
  title?: string;
  items: ContextMenuItem[];
  onClose: () => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({
  x,
  y,
  title,
  items,
  onClose,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 8;
    const left = Math.max(
      pad,
      Math.min(window.innerWidth - rect.width - pad, x)
    );
    const top = Math.max(
      pad,
      Math.min(window.innerHeight - rect.height - pad, y)
    );
    setPos({ left, top });
  }, [x, y, items.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    const onResize = () => onClose();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[90]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        ref={menuRef}
        role="menu"
        style={{ left: pos.left, top: pos.top }}
        className="fixed min-w-[230px] max-w-[280px] overflow-hidden rounded-xl border border-[#2C333F] bg-[#13161B]/98 py-1.5 text-xs text-[#E2E8F0] shadow-2xl backdrop-blur-md"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {title && (
          <div className="border-b border-[#232830] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-[#64748B] truncate">
            {title}
          </div>
        )}
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <React.Fragment key={item.id}>
              {item.dividerAbove && (
                <div className="my-1 border-t border-[#232830]" />
              )}
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  if (item.disabled) return;
                  item.onSelect();
                  onClose();
                }}
                className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  item.danger
                    ? 'text-[#F87171] hover:bg-[#EF4444]/15 hover:text-[#FCA5A5]'
                    : item.active
                      ? 'bg-[#3B82F6]/15 text-[#93C5FD] hover:bg-[#3B82F6]/25'
                      : 'text-[#E2E8F0] hover:bg-[#232830] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {Icon && (
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        item.danger
                          ? 'text-[#F87171]'
                          : item.active
                            ? 'text-[#60A5FA]'
                            : 'text-[#94A3B8]'
                      }`}
                    />
                  )}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.shortcut && (
                  <span className="shrink-0 font-mono text-[10px] text-[#64748B]">
                    {item.shortcut}
                  </span>
                )}
              </button>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
