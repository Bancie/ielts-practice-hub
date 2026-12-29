/**
 * robots.txt product tokens for chat link-preview crawlers.
 * Only tokens verified from operator documentation or the operator's own
 * robots.txt are listed. Telegram and Zalo are omitted because neither
 * publishes a crawler token that could be verified.
 */
export const PREVIEW_CRAWLER_TOKENS = [
  "facebookexternalhit",
  "Twitterbot",
  "Slackbot-LinkExpanding",
  "Slack-ImgProxy",
  "Discordbot",
  "WhatsApp",
  "LinkedInBot",
] as const;

export function renderRobotsTxt(
  tokens: readonly string[] = PREVIEW_CRAWLER_TOKENS,
): string {
  const groups = tokens
    .map((token) => `User-agent: ${token}\nAllow: /\n`)
    .join("\n");
  return `${groups}\nUser-agent: *\nDisallow: /\n`;
}
