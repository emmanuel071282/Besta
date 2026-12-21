import { Link } from "wouter";
import { MapPin, RotateCcw, ShieldCheck, Truck } from "lucide-react";

export function Footer() {
  return (
    <footer className="bg-primary text-primary-foreground mt-20">
      <div className="border-b border-primary-foreground/10">
        <div className="container mx-auto px-4 md:px-6 py-6 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs uppercase tracking-widest text-primary-foreground/70">
          <div className="flex items-center gap-3"><RotateCcw className="w-4 h-4 text-brand" /> 10-day returns, 30-day exchange</div>
          <div className="flex items-center gap-3"><Truck className="w-4 h-4 text-brand" /> Free return pickup</div>
          <div className="flex items-center gap-3"><ShieldCheck className="w-4 h-4 text-brand" /> Secure payments by Razorpay</div>
        </div>
      </div>
      <div className="container mx-auto px-4 md:px-6 pt-16 pb-28 md:pt-20">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-12 md:gap-8">
          
          <div className="space-y-6">
            <h3 className="font-display text-3xl font-bold tracking-tighter">BESTA</h3>
            <p className="font-editorial italic text-lg text-primary-foreground/80 max-w-xs leading-snug">
              Fashion that moves fast. Prices that stay honest.
            </p>
            <div className="flex flex-col gap-3 text-sm text-primary-foreground/60">
              <Link href="/store-locator" className="flex items-center gap-2 hover:text-white transition-colors"><MapPin className="w-4 h-4" /> Find a BESTA store</Link>
            </div>
          </div>

          <div className="space-y-4">
            <h4 className="text-xs uppercase tracking-widest font-semibold text-primary-foreground/80">Shop</h4>
            <ul className="space-y-3 text-sm text-primary-foreground/60">
              <li><Link href="/category/Mens" className="hover:text-white transition-colors">Mens</Link></li>
              <li><Link href="/category/Ladies" className="hover:text-white transition-colors">Ladies</Link></li>
              <li><Link href="/category/Kids" className="hover:text-white transition-colors">Kids</Link></li>
              <li><Link href="/category/Accessories" className="hover:text-white transition-colors">Accessories</Link></li>
              <li><Link href="/category/Footwear" className="hover:text-white transition-colors">Footwear</Link></li>
              <li><Link href="/category/Cosmetics" className="hover:text-white transition-colors">Cosmetics</Link></li>
            </ul>
          </div>

          <div className="space-y-4">
            <h4 className="text-xs uppercase tracking-widest font-semibold text-primary-foreground/80">Help</h4>
            <ul className="space-y-3 text-sm text-primary-foreground/60">
              <li><Link href="/login" className="hover:text-white transition-colors">My Account</Link></li>
              <li>
                <button
                  onClick={() => window.dispatchEvent(new CustomEvent("open-besta-chat"))}
                  data-testid="button-footer-returns"
                  className="hover:text-white transition-colors text-left"
                >
                  Returns & Exchange
                </button>
              </li>
              <li><Link href="/exchange-policy" className="hover:text-white transition-colors">Exchange Policy</Link></li>
              <li><Link href="/orders" className="hover:text-white transition-colors">Track Order</Link></li>
              <li><Link href="/store-locator" className="hover:text-white transition-colors" data-testid="link-footer-store-locator">Store Locator</Link></li>
              <li><a href="#" className="hover:text-white transition-colors">Contact Us</a></li>
            </ul>
          </div>

          <div className="space-y-4">
            <h4 className="text-xs uppercase tracking-widest font-semibold text-primary-foreground/80">Newsletter</h4>
            <p className="text-sm text-primary-foreground/60">Be first to know about new drops and members-only offers.</p>
            <form className="flex mt-2" onSubmit={(e) => e.preventDefault()}>
              <input 
                type="email" 
                placeholder="Email address" 
                aria-label="Email address"
                className="bg-transparent border-b border-primary-foreground/30 px-0 py-2 text-sm w-full focus:outline-none focus:border-primary-foreground transition-colors placeholder:text-primary-foreground/40"
              />
              <button className="text-xs uppercase tracking-widest font-semibold ml-4 text-brand hover:text-white transition-colors">
                Join
              </button>
            </form>
          </div>

        </div>
        
        <div className="mt-16 md:mt-24 pt-8 border-t border-primary-foreground/10 flex flex-col md:flex-row justify-between items-center gap-4 text-xs text-primary-foreground/40">
          <p>&copy; {new Date().getFullYear()} Besta Fashion Shopping. All rights reserved.</p>
          <div className="flex gap-6">
            <a href="/privacy" className="hover:text-white transition-colors">Privacy Policy</a>
            <a href="/delete-account" className="hover:text-white transition-colors">Delete Account</a>
            <a href="#" className="hover:text-white transition-colors">Terms of Service</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
