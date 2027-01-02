# Naming rules

How names are written in this project's code. ESLint checks most of this (`@typescript-eslint/naming-convention` in the ESLint config); a wrong name fails `npm run lint`, the pre-commit hook and CI. The rules marked "by review" cannot be checked by a tool.

## 1. Names we own

| What                                               | Style                                                           | Examples                                                 | Checked by             |
| -------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------- | ---------------------- |
| Variables, parameters, functions, methods          | `camelCase`                                                     | `dayRecord`, `readItems()`                               | lint                   |
| Constants with a fixed value, at the top of a file | `UPPER_SNAKE_CASE` (camelCase is also fine)                     | `MAX_ROWS_PER_DAY`                                       | lint                   |
| Types, interfaces, classes, enums                  | `PascalCase`, no `I` prefix                                     | `StepEvent`, `FetchResult`                               | lint                   |
| React components                                   | `PascalCase`, only in `.tsx` / `.jsx` files                     | `GoalScreen`                                             | lint                   |
| Booleans, including boolean props                  | start with `is`, `has`, `can`, `should`, `did`, `will` or `was` | `isHosted`, `hasSlot`, `shouldRetry`                     | lint (TypeScript only) |
| Acronyms                                           | written as a word                                               | `userId`, `apiUrl`, `oauthTable`, not `userID`, `apiURL` | lint                   |
| Unused parameter                                   | leading underscore                                              | `_event`, `_context`                                     | lint                   |
| Lambda entry point                                 | `handler`                                                       | `export const handler = ...`                             | by review              |

Refused as too vague: `tmp`, `temp`, `foo`, `obj`, `val`, `arr`, `stuff`.

## 2. Saying what a name holds (by review)

- **Functions start with a verb**: `get` / `read` (fetch something), `calc` / `build` (work something out), `write` / `update` / `delete` (change stored data), `is` / `has` (return a boolean), `to` / `parse` / `format` (convert). React event handlers are `handleSave`; the matching prop is `onSave`.
- **Lists are plural** (`accounts`, `dayRecords`); a lookup says its key: `ownerById`.
- **Units go in the name** when a number has one: `weightKg`, `timeoutMs`, `expiresAtSec`, `backDays`.
- **Dates and times**: `...Date` for a calendar day (`startDate`), `...At` for a moment (`updatedAt`), `...Ms` / `...Sec` for a length of time.
- **Promises**: `...Promise` for one, `...Promises` for a list.
- **No abbreviations** beyond the common ones: `id`, `url`, `api`, `db`, `env`, `err`, `min`, `max`, `avg`, `tz`. One-letter names only inside a one-line callback or a loop counter (`rows.map((r) => r.value)`).
- **Tests**: the title starts with the test ID where there is one.

## 3. Names we do not own: never rename

These are stored, sent or read by something else, so a rename breaks live data or a client. Lint leaves them alone because they appear as object properties or through destructuring.

- DynamoDB attribute and table names, S3 keys.
- API request and response fields, and MCP tool names and arguments.
- Fields of outside services (OAuth `access_token`, Cognito claims such as `email_verified`).
- Environment variables and infrastructure parameters.
- Keys saved in the browser (`localStorage`).

When an outside name is copied into a local variable, the variable follows section 1 and the outside name stays on the property: `Key: { serviceID: serviceId }`.

A **new** stored attribute or API field is `camelCase` (a DynamoDB time-to-live attribute is always `ttl`). A new environment variable is `UPPER_SNAKE_CASE`.

## 4. Other names

| What                     | Style                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------ |
| Module files             | one style per project, see below                                                           |
| React component files    | `PascalCase.tsx`, one component per file, same name                                        |
| Tests                    | the module's name plus `.test`                                                             |
| Scripts, docs, workflows | `kebab-case` (docs in capitals: `PENTEST-PLAN.md`)                                         |
| Infrastructure resources | `PascalCase` for new ones; existing ones keep their names (a rename replaces the resource) |
| Git branches             | `claude/<topic>` for Claude's work                                                         |

## 5. Changing or switching off a rule

- A rule change goes in the ESLint config and this file in the same commit.
- `// eslint-disable-next-line @typescript-eslint/naming-convention -- <reason>` is allowed only for an outside name that lint cannot see is one. Say which outside system owns the name.

## 6. This project

- Module files are lower case, `kebab-case.ts` when more than one word (`mcp-server.ts`); React pages and components are `PascalCase.tsx`.
- Never rename: the data table's attributes, the fields of the plan and projection types that are stored or returned by the API (`src/shared/types.ts`), the MCP tool names and arguments, and PocketSmith's field names.
