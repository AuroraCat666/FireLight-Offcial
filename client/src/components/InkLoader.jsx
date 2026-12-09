export default function InkLoader() {
 return (
 <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none bg-ink-900/25 backdrop-blur-sm">
 <div className="relative">
 {/* Ink splash circle */}
 <div className="w-16 h-16 rounded-full border-4 border-accent/25 animate-ink-spread"></div>
 <div className="absolute inset-0 w-16 h-16 rounded-full border-t-4 border-accent-strong animate-spin"></div>
 <div className="absolute inset-0 flex items-center justify-center">
 <span className="text-accent-deep font-bold text-sm">F</span>
 </div>
 </div>
 </div>
);
}
