import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogBody, DialogContent, DialogHeader } from "../../components/ui/dialog";
import { useAuthStore } from "../../store/authStore";
import GuidePlayer from "./GuidePlayer";
import { hasSeenGuide, markGuideSeen, useGuideStore } from "./guideStore";

/**
 * The getting-started video in a dialog. Opens by itself the first time a
 * signed-in user reaches the dashboard (remembered per user in this browser),
 * and any time from the "Guide" button in the top bar or the account menu.
 * Rendered once, in DashboardLayout.
 */
export default function OnboardingGuide() {
  const { user, isAuthenticated } = useAuthStore();
  const open = useGuideStore((s) => s.open);
  const setOpen = useGuideStore((s) => s.setOpen);
  const navigate = useNavigate();
  const userKey = user?.id || user?.email || null;

  useEffect(() => {
    if (isAuthenticated && userKey && !hasSeenGuide(userKey)) useGuideStore.getState().setOpen(true);
  }, [isAuthenticated, userKey]);

  const close = () => {
    setOpen(false);
    if (userKey) markGuideSeen(userKey);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
      <DialogContent size="xl" className="max-w-3xl">
        <DialogHeader
          title="How Retention Marketers works"
          description="A short guided video. Replay it any time from the Guide button at the top of the page."
        />
        <DialogBody className="px-5 py-4">
          <GuidePlayer
            company={user?.company_name ?? ""}
            onNavigate={(path) => {
              close();
              navigate(path);
            }}
          />
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
