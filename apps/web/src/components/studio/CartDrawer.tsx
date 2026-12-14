"use client";

import { Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { formatInr } from "@/lib/catalog";
import type { CartItem } from "@/types/store";

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQty: (key: string, delta: number) => void;
  onRemoveItem: (key: string) => void;
  onProceedToCheckout: () => void;
}

export function CartDrawer({
  isOpen,
  items,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onProceedToCheckout,
}: CartDrawerProps) {
  if (!isOpen) return null;

  const subtotal = items.reduce(
    (sum, item) => sum + item.unitPriceInr * item.quantity,
    0,
  );

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md min-w-0 flex-col overflow-x-hidden border-l border-zinc-800 bg-zinc-950 text-zinc-100 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-amber-400" />
            <h2 className="text-base font-semibold">Collector Bag</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bag"
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900 text-zinc-500">
                <ShoppingBag className="h-6 w-6" />
              </div>
              <p className="mt-4 text-sm font-medium text-zinc-300">
                Your collector bag is empty
              </p>
              <p className="mt-1 max-w-xs text-xs text-zinc-500">
                Browse collectibles, preview materials in 3D, and add pieces to
                your bag—no login needed until checkout.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {items.map((item) => (
                <div
                  key={item.key}
                  className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-zinc-100">
                        {item.product.name}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
                        {item.product.sku} · {item.scale.ratio}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.key)}
                      aria-label={`Remove ${item.product.name}`}
                      className="text-zinc-500 transition hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-3 flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950/70 px-2.5 py-1.5 text-xs">
                    <span
                      className="h-3 w-3 rounded-full border border-white/25"
                      style={{ backgroundColor: item.material.swatchHex }}
                    />
                    <span className="font-medium text-zinc-200">
                      {item.material.name}
                    </span>
                    <span className="ml-auto text-zinc-500">
                      {item.material.leadTime}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center justify-between">
                    <div className="inline-flex items-center rounded-lg border border-zinc-800 bg-zinc-950">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.key, -1)}
                        className="p-1.5 text-zinc-400 transition hover:text-zinc-100"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-7 text-center font-mono text-xs font-semibold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.key, 1)}
                        className="p-1.5 text-zinc-400 transition hover:text-zinc-100"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <span className="font-mono text-sm font-semibold text-zinc-100">
                      {formatInr(item.unitPriceInr * item.quantity)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="border-t border-zinc-800 bg-zinc-950 p-5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-400">Estimated Subtotal</span>
              <span className="font-mono text-lg font-bold text-zinc-100">
                {formatInr(subtotal)}
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-500">
              Free insured Pan-India delivery on orders above ₹1,999.
            </p>
            <button
              type="button"
              onClick={onProceedToCheckout}
              className="mt-4 w-full rounded-xl bg-amber-500 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400"
            >
              Proceed to Buy · {formatInr(subtotal)}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
