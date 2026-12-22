// React Native permission prompts share the current Activity. Never open two together.
let pending = Promise.resolve();
export function requestDriverPermission(prompt: () => Promise<boolean>) {
  const result = pending.then(prompt);
  pending = result.then(() => undefined, () => undefined);
  return result;
}
