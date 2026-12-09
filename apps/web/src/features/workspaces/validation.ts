// Mirrors the backend WorkspaceCreateRequest limits (name 1-150 after trimming, description <= 2000).
export const MAX_WORKSPACE_NAME_LENGTH = 150;
export const MAX_WORKSPACE_DESCRIPTION_LENGTH = 2000;

export interface WorkspaceFormErrors {
  name?: string;
  description?: string;
}

export function validateWorkspaceForm(name: string, description: string): WorkspaceFormErrors {
  const errors: WorkspaceFormErrors = {};
  const trimmedName = name.trim();
  if (!trimmedName) errors.name = "Enter a workspace name.";
  else if (trimmedName.length > MAX_WORKSPACE_NAME_LENGTH)
    errors.name = `Keep the name under ${MAX_WORKSPACE_NAME_LENGTH} characters.`;
  if (description.trim().length > MAX_WORKSPACE_DESCRIPTION_LENGTH)
    errors.description = `Keep the description under ${MAX_WORKSPACE_DESCRIPTION_LENGTH} characters.`;
  return errors;
}
