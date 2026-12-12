import { z } from "zod";
import { ApiError } from "./errors";

const title = z
  .string()
  .trim()
  .min(1, "Add a project title.")
  .max(80, "Keep the title to 80 characters or fewer.");

const displayName = z
  .string()
  .trim()
  .min(1, "Add your name.")
  .max(30, "Keep your name to 30 characters or fewer.");

const role = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Every role needs a name.")
    .max(60, "Keep role names to 60 characters or fewer."),
  emoji: z
    .string()
    .trim()
    .max(16, "Use a short emoji.")
    .optional()
    .default(""),
  description: z
    .string()
    .trim()
    .max(200, "Keep role descriptions to 200 characters or fewer.")
    .optional()
    .default(""),
});

export const createRoomSchema = z
  .object({
    title,
    hostName: displayName,
    memberCount: z
      .number()
      .int("Group size must be a whole number.")
      .min(2, "A group needs at least 2 people.")
      .max(30, "RoleCall supports up to 30 people."),
    roles: z.array(role).max(30),
  })
  .superRefine((value, ctx) => {
    if (value.roles.length !== value.memberCount) {
      ctx.addIssue({
        code: "custom",
        path: ["roles"],
        message: `Add exactly ${value.memberCount} roles, one for each person.`,
      });
      return;
    }

    const seen = new Set<string>();
    value.roles.forEach((item, index) => {
      const key = item.name.toLowerCase();
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["roles", index, "name"],
          message: "Role names must be unique in this room.",
        });
      }
      seen.add(key);
    });
  });

export const joinRoomSchema = z.object({
  name: displayName,
});

export const preferencesSchema = z.object({
  roleIds: z
    .array(z.string().uuid("That role is not valid."))
    .min(1, "Pick at least one role.")
    .max(3, "Pick at most three roles."),
});

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type JoinRoomInput = z.infer<typeof joinRoomSchema>;
export type PreferencesInput = z.infer<typeof preferencesSchema>;

export function toValidationError(error: z.ZodError): ApiError {
  return new ApiError(
    "INVALID_INPUT",
    "Please fix the highlighted fields.",
    error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    })),
  );
}
