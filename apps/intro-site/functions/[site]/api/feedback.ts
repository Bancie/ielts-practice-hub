import { handleFeedbackRequest, type FeedbackEnv } from "../../_lib/feedback";

export const onRequest: PagesFunction<FeedbackEnv> = async (context) => {
  const site = String(context.params.site ?? "");
  return handleFeedbackRequest(context.request, context.env, site);
};
