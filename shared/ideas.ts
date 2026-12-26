/** The ideas in "What's to come" people can say they'd like. An id is what's counted, so keep it when the words change. */
export const IDEA_IDS = ['media', 'suggestions', 'shelves', 'calendar'] as const;
export type IdeaId = (typeof IDEA_IDS)[number];
