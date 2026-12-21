import { afterEach, expect, it, vi } from "vitest";
import { ref } from "vue";
import { useNomadNavigation } from "@/components/nomadnetwork/useNomadNavigation.js";

afterEach(() => vi.unstubAllGlobals());

it.each(["a", "b"])("keeps the latest path when the next destination is %s", async (destination) => {
    const selectedNode = ref({ destination_hash: "a" });
    const selectedNodePath = ref(null);
    const first = Promise.withResolvers();
    const get = vi
        .fn()
        .mockReturnValueOnce(first.promise)
        .mockResolvedValueOnce({ data: { path: { hops: 2 } } });
    vi.stubGlobal("api", { get });
    const { getNodePath } = useNomadNavigation({ selectedNode, selectedNodePath });
    const stale = getNodePath("a");
    selectedNode.value = { destination_hash: destination };
    await getNodePath(destination);
    first.resolve({ data: { path: { hops: 5 } } });
    await stale;
    expect(selectedNodePath.value).toEqual({ hops: 2 });
});
