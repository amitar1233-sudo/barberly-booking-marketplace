import { useEffect } from "react";

type PageMeta = {
  title: string;
  description: string;
  ogTitle: string;
  ogDescription: string;
};

function setMeta(selector: string, content: string) {
  document.querySelector<HTMLMetaElement>(selector)?.setAttribute("content", content);
}

/** Updates the title and the description tags declared in index.html for the current page. */
export function usePageMeta({ title, description, ogTitle, ogDescription }: PageMeta) {
  useEffect(() => {
    document.title = title;
    setMeta('meta[name="description"]', description);
    setMeta('meta[property="og:title"]', ogTitle);
    setMeta('meta[property="og:description"]', ogDescription);
  }, [title, description, ogTitle, ogDescription]);
}
