// A small TypeScript host that uses the package the way an application does.
// It is never run: consumer.test.js compiles it against the published type
// declarations, which it reaches through the package name and its `exports`.
import {
  TerminologyProvider,
  createDefaultTerminologyModule,
  createDefaultTerminologyServices
} from '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology';
import type {
  Concept,
  SearchOptions,
  SearchResult,
  TerminologyCapabilities,
  TerminologyProviderSummary
} from '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology';

const SYSTEM = 'https://example.invalid/synthetic';

const CONCEPTS: Concept[] = [
  { code: 'SYN-1', display: 'Synthetic term one', system: SYSTEM },
  { code: 'SYN-2', display: 'Synthetic term two', system: SYSTEM }
];

class SyntheticProvider extends TerminologyProvider {
  override get id(): string {
    return 'synthetic';
  }

  override get displayName(): string {
    return 'Synthetic terms';
  }

  override get systemUri(): string {
    return SYSTEM;
  }

  override get capabilities(): TerminologyCapabilities {
    return { search: true, lookup: true, hierarchy: false, validate: true };
  }

  override async search(term: string, options: SearchOptions = {}): Promise<SearchResult> {
    const matches = CONCEPTS.filter(({ display = '' }) => display.includes(term));
    const offset = options.offset ?? 0;
    return { concepts: matches.slice(offset, offset + (options.limit ?? 20)), total: matches.length };
  }

  override async lookup(code: string): Promise<Concept | null> {
    return CONCEPTS.find(concept => concept.code === code) ?? null;
  }

  override async validate(code: string): Promise<{ valid: boolean; message?: string }> {
    return await this.lookup(code) ? { valid: true } : { valid: false, message: 'Unknown code' };
  }
}

const provider = new SyntheticProvider();

export const terminologyModule = createDefaultTerminologyModule({
  disabledProviderIds: [ 'atc' ],
  providers: [ provider ]
});

const { terminologyRegistry } = createDefaultTerminologyServices({
  enableSnomed: false,
  providers: [ provider ]
});

export const providers: TerminologyProviderSummary[] = terminologyRegistry.listProviders();
export const providerIds: string[] = providers.map(({ id }) => id);

export async function findFirst(term: string): Promise<Concept | undefined> {
  const { concepts } = await terminologyRegistry.search(term, provider.id, { limit: 1 });
  return concepts[0];
}
