import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Product } from "@shared/schema";

export interface CartItem {
  product: Product;
  quantity: number;
  selectedSize: string;
}

interface CartStore {
  items: CartItem[];
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  addItem: (product: Product, quantity?: number, size?: string) => void;
  removeItem: (productId: number, size?: string) => void;
  updateQuantity: (productId: number, quantity: number, size?: string) => void;
  clearCart: () => void;
}

function cartKey(productId: number, size?: string) {
  return `${productId}__${size || ""}`;
}

const useCartStore = create<CartStore>()(
  persist(
    (set) => ({
      items: [],
      isOpen: false,
      
      setIsOpen: (isOpen) => set({ isOpen }),
      
      addItem: (product, quantity = 1, size = "") => {
        set((state) => {
          const existingItem = state.items.find(
            (item) => item.product.id === product.id && item.selectedSize === size
          );
          
          if (existingItem) {
            return {
              items: state.items.map((item) =>
                item.product.id === product.id && item.selectedSize === size
                  ? { ...item, quantity: item.quantity + quantity }
                  : item
              ),
              isOpen: true,
            };
          }
          
          return {
            items: [...state.items, { product, quantity, selectedSize: size }],
            isOpen: true,
          };
        });
      },
      
      removeItem: (productId, size) => {
        set((state) => ({
          items: state.items.filter(
            (item) => !(item.product.id === productId && (size === undefined || item.selectedSize === size))
          ),
        }));
      },
      
      updateQuantity: (productId, quantity, size) => {
        set((state) => ({
          items: quantity > 0 
            ? state.items.map((item) =>
                item.product.id === productId && (size === undefined || item.selectedSize === size)
                  ? { ...item, quantity }
                  : item
              )
            : state.items.filter(
                (item) => !(item.product.id === productId && (size === undefined || item.selectedSize === size))
              ),
        }));
      },
      
      clearCart: () => set({ items: [] }),
    }),
    {
      name: "fashion-cart-storage",
      partialize: (state) => ({ items: state.items }),
    }
  )
);

// Totals are worked out on each render. As getters inside the store they were frozen at 0
// after the first change, and broke loading the saved bag when the page was reloaded.
export function useCart() {
  const store = useCartStore();
  return {
    ...store,
    cartTotal: store.items.reduce((total, item) => total + Number(item.product.price) * item.quantity, 0),
    itemCount: store.items.reduce((count, item) => count + item.quantity, 0),
  };
}
