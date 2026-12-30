/** Where a request came from. The database allows only these. */
export const APPS = { website: "Mitra", claude: "Claude", chatgpt: "ChatGPT", slack: "Slack" } as const;
export type Via = keyof typeof APPS;
