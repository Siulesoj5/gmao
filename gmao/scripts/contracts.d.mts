export const CONTRACT: string;
export const METHODS: string[];
export interface ContractOperation {
  method: string;
  path: string;
  key: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- documento OpenAPI sin tipar
  operation: Record<string, any>;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- documento OpenAPI sin tipar
export function loadContract(ref?: string): Promise<Record<string, any>>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- documento OpenAPI sin tipar
export function listOperations(doc: Record<string, any>): ContractOperation[];
