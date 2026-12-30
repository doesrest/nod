import type { NavItem } from "./platform/ui";

export const product = {
  name: "Nod",
  slug: "nod",
  tagline: "Nothing big without your nod.",
  scripts: [] as string[],
  waitingAt: "/requests",
  navigation: [
    { label: "Requests", href: "/requests", icon: "hand" },
    { label: "Rules", href: "/rules", icon: "list-checks" },
    { label: "Agents", href: "/agents", icon: "bot" },
    { label: "Log", href: "/log", icon: "history" },
    { label: "Settings", href: "/settings", icon: "settings" },
  ] satisfies NavItem[] as NavItem[],
  example: { path: "/requests", body: { agent: "Support", action: "refund.create", detail: "Order 1042 arrived broken", amount: 18000, wait: 20 } },
  agentLimit: "An agent’s key can ask, but it can’t answer or change rules.",
  agentGuide:
    "Nod decides what agents may do. Before anything that sends, pays, deletes or publishes, call ask_permission with your name, a short action such as refund.create, what exactly you’re about to do and the amount in cents if money is involved. Continue only if the status is allowed. If it’s waiting, call get_request until a person has answered. If it’s refused or expired, don’t do it.",
};
