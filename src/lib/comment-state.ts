import { FeedbackComment, Project } from "./types";

export function optimisticallyToggleComment(
  project: Project,
  commentId: string,
  actorName: string,
  now = new Date().toISOString()
): { project: Project; previous: FeedbackComment | undefined } {
  const previous = project.comments.find((comment) => comment.id === commentId);
  if (!previous) return { project, previous };
  const resolved = !previous.is_resolved;
  return {
    previous,
    project: {
      ...project,
      comments: project.comments.map((comment) => comment.id !== commentId ? comment : {
        ...comment,
        is_resolved: resolved,
        resolved_by: resolved ? actorName : undefined,
        resolved_at: resolved ? now : undefined,
      }),
    },
  };
}

export function replaceComment(project: Project, comment: FeedbackComment): Project {
  return { ...project, comments: project.comments.map((item) => item.id === comment.id ? comment : item) };
}

export function restoreComment(project: Project, previous: FeedbackComment | undefined): Project {
  if (!previous) return project;
  return replaceComment(project, previous);
}
