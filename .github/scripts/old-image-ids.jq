# The package versions to delete, from GitHub's list of them. Kept: the newest $keep of each channel (master-…, dev-…),
# the newest 3 of the others, and whatever a moving tag (master, dev) is on.
def channel: [.metadata.container.tags[] | capture("^(?<c>[a-z]+)-[0-9a-f]{12}$").c][0] // "none";
def moving: any(.metadata.container.tags[]; test("^[a-z]+$"));
sort_by(.created_at) | reverse
| group_by(channel)[]
| (if (.[0] | channel) == "master" or (.[0] | channel) == "dev" then $keep else 3 end) as $n
| sort_by(.created_at) | reverse | .[$n:][]
| select(moving | not) | .id
