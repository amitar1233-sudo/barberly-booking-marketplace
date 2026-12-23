import { useEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/** Start new pages at the top; leave back/forward scroll restoration to the browser. */
export function ScrollToTop() {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();

  useEffect(() => {
    if (navigationType !== "POP") window.scrollTo(0, 0);
  }, [pathname, navigationType]);

  return null;
}
