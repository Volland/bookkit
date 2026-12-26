import tseslint from 'typescript-eslint';

// The stages and reviews of a flow are named in src/flows/ and in the review register only; other
// code asks the type or the publisher. Idea, outline, draft, final and concept belong to every flow.
const NAMES = 'alpha|beta|editorial|technical|development|copy|continuity|early-access|complete|production|published';
// Clarity and wording are finding kinds as well, so only a comparison with a role is a mistake.
const ROLES = `${NAMES}|clarity|wording`;
const message = 'Read stages and reviews from the type and the publisher (src/flows/), not by name.';

export default tseslint.config({ ignores: ['dist'] }, ...tseslint.configs.recommended, {
  files: ['src/**/*.ts'],
  ignores: ['src/flows/**', 'src/review/register.ts'],
  rules: {
    'no-restricted-syntax': [
      'error',
      { selector: `Literal[value=/^(${NAMES})$/]`, message },
      { selector: `MemberExpression[computed=false] > Identifier.property[name=/^(alpha|beta|editorial|technical|continuity)$/]`, message },
      { selector: `BinaryExpression[left.property.name=/^(role|stage)$/] > Literal[value=/^(${ROLES})$/]`, message },
    ],
  },
});
