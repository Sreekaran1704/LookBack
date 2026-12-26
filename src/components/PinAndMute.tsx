import { sharingRepository, type Person } from '../data/sharingRepository';
import { ListGroup, ListRow } from './ListParts';

/** Where a friend stands in Chatter, and whether their messages call out: as switches on their own page (in the list: `ChatterRows`). */
export function PinAndMute({ person }: { person: Person }) {
  const id = person.id;
  return (
    <ListGroup plain>
      <ListRow label="Pin to the top" hint="Keeps them above everyone else in Chatter"
        toggle={{ checked: person.pinned, busy: false, disabled: false, onChange: (on) => void sharingRepository.setPinned(id, on) }} />
      <ListRow label="Mute messages" sub="They still arrive, without a notification"
        toggle={{ checked: person.muted, busy: false, disabled: false, onChange: (on) => void sharingRepository.setMuted(id, on) }} />
    </ListGroup>
  );
}
