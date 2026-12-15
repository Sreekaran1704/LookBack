/**
 * Search by meaning (feature 2), on the phone, built in (always on since 2026-12-14): multi-qa-mpnet (free, Apache-2.0;
 * ~104 MB, downloaded once by itself, only on Wi-Fi) turns each page into a sentence vector, kept in `entry_vectors` (phone only). The worker keeps
 * the index up to date in the background; the page search (`openMeaningSearch`) turns the query into a vector and
 * finds the pages that mean the same. The ranking is pure, in lib/semanticSearch.ts.
 */
import { createTextEmbedder } from 'react-native-executorch';
import { getNetworkStateAsync, NetworkStateType } from 'expo-network';
import { entriesRepository, meaningIndexRepository } from '../data';
import { meaningHits, meaningText, sourceKey, worthIndexing } from '../lib/semanticSearch';
import { createModelFeature } from './feature';
import { fetchModel, MEANING_MODEL } from './models';

async function openEmbedder() {
  const model = await createTextEmbedder(await fetchModel(MEANING_MODEL));
  return { embed: (text: string) => model.embed(text), dispose: () => model.dispose() };
}

export const meaningSearch = createModelFeature({
  name: 'meaning search',
  model: MEANING_MODEL,
  isOn: async () => true,
  setOn: async () => undefined,
  // Never on mobile data: 104 MB nobody asked for. It waits for Wi-Fi (checked on each run).
  mayDownload: async () => {
    const network = await getNetworkStateAsync().catch(() => null);
    return network?.type === NetworkStateType.WIFI && network.isInternetReachable !== false;
  },
  async work(left, stopped) {
    const [entries, indexed] = await Promise.all([entriesRepository.getAll(), meaningIndexRepository.getAll()]);
    const have = new Map(indexed.map((v) => [v.id, v.source]));
    const pages = entries
      .filter((e) => !e.id.startsWith('seed-'))
      .map((e) => ({ id: e.id, text: meaningText(e) }))
      .filter((p) => worthIndexing(p.text));
    await meaningIndexRepository.removeExcept(new Set(pages.map((p) => p.id)));
    const waiting = pages.filter((p) => have.get(p.id) !== sourceKey(p.text));
    if (!waiting.length) return;
    left(waiting.length);
    const embedder = await openEmbedder();
    try {
      const started = Date.now();
      for (const [i, page] of waiting.entries()) {
        if (stopped()) break;
        await meaningIndexRepository.put(page.id, sourceKey(page.text), await embedder.embed(page.text));
        left(waiting.length - i - 1);
      }
      console.log('MEANING', JSON.stringify({ indexed: waiting.length, ms: Date.now() - started }));
    } finally {
      embedder.dispose();
    }
  },
});

export interface MeaningSearch {
  /** The pages (of `allowed`, if given) that mean what the query means, best first. */
  find(query: string, allowed?: ReadonlySet<string>): Promise<{ id: string; score: number }[]>;
  close(): void;
}

/** Opens search by meaning for a search session (null when it's off or not ready): loads the model and the index. */
export async function openMeaningSearch(): Promise<MeaningSearch | null> {
  if (!(await meaningSearch.ready())) return null;
  const [embedder, vectors] = await Promise.all([openEmbedder(), meaningIndexRepository.getAll()]);
  let closed = false;
  return {
    async find(query, allowed) {
      if (closed || !query.trim()) return [];
      const started = Date.now();
      const qv = await embedder.embed(query.trim());
      const hits = meaningHits(qv, vectors, allowed);
      console.log('MEANING', JSON.stringify({ query: query.length, ms: Date.now() - started, hits: hits.map((h) => +h.score.toFixed(2)) }));
      return hits;
    },
    close() {
      closed = true;
      embedder.dispose();
    },
  };
}
