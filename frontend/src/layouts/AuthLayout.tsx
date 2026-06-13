import { Outlet } from "react-router-dom";
import { MessageSquareText } from "lucide-react";

export default function AuthLayout() {
  return (
    <div className="min-h-screen bg-[#161616] text-white flex flex-col items-center justify-center p-4">
      {/* Branding */}
      <div className="flex flex-col items-center mb-8">
        <div className="flex items-center gap-2 mb-2 text-3xl font-bold">
          <MessageSquareText className="h-8 w-8 text-primary" />
          <span>RetentionMarketers</span>
        </div>
        <p className="text-muted-foreground text-center max-w-md">
          Turn WhatsApp into your most powerful marketing channel.
        </p>
      </div>

      {/* Form Container */}
      <div className="w-full max-w-md bg-[#222425] rounded-2xl p-8 shadow-2xl border border-gray-700">
        <Outlet />
      </div>

      <div className="mt-8 text-sm text-muted-foreground">
        © {new Date().getFullYear()} RetentionMarketers. All rights reserved.
      </div>
    </div>
  );
}
