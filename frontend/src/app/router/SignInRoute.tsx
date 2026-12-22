import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useGuestHold, signedInLandingPath } from "@/app/router/routeGuards";
import { clearPendingSignInNotice, isSignInNoticeKind, peekPendingSignInNotice } from "@/app/router/signInNotice";
import { SignInView } from "@/features/auth-next/SignInPageNext";
import { useAuth } from "@/shared/auth/AuthProvider";

/**
 * The sign-in route (ADR 062): SignInPageNext's view wired to auth. The guest guard is held while signing in so
 * the success check can show before the page navigates on its own.
 */
export function SignInPage() {
  const auth = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const guard = useGuestHold();
  const state = location.state as { notice?: unknown } | null;
  const query = new URLSearchParams(location.search).get("notice");
  const notice = isSignInNoticeKind(state?.notice) ? state.notice : isSignInNoticeKind(query) ? query : peekPendingSignInNotice();

  useEffect(() => {
    clearPendingSignInNotice();
  }, []);

  return (
    <SignInView
      notice={notice}
      helpHref="/#help"
      onSubmit={async (request) => {
        guard?.hold();
        try {
          await auth.signIn(request);
        } catch (error) {
          guard?.release();
          throw error;
        }
      }}
      onSignedIn={() => navigate(signedInLandingPath(location.state), { replace: true })}
    />
  );
}
