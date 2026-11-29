// One community update. The text is added with textContent, never as markup.
import { element } from "/assets/catalog.js";

export const POST_TAGS = { update: "Update", milestone: "Milestone", question: "Question", thanks: "Thank you" };

export function postCard(post, tag = "li") {
  const card = element(tag, "", "card post");
  const date = (post.published ?? post.updated ?? "").slice(0, 10);
  card.append(
    element("h2", post.title || "Untitled"),
    element("p", [POST_TAGS[post.tag] ?? post.tag, date, "by Afham"].filter(Boolean).join(" · "), "muted"),
    element("p", post.body, "body"),
  );
  return card;
}
