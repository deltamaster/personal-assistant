# Level 0 game model

Player-facing page: `/game/`. This note is for implementers. The page does not show it.

## Time

One run is 90 days. Two cycles make one day, so one cycle is 12 hours. The run is 180 cycles. Each cycle draws 2 or 3 visitor requests.

A duration shorter than 12 hours still occupies the cycle in which it happens, because the timeline cannot show anything finer.

## Failures and recovery

| Event | Real length | In the run |
|---|---|---|
| Port scan or break-in attempt | Minutes. An exposed home service is probed constantly. | One cycle. With no host firewall on the path, the first successful wave compromises the site and later waves do not repair it. A wired firewall drops every wave. |
| Public IP or DNS record change | The address change is immediate. A DDNS client updates within minutes. Without it, the name stays wrong until someone edits the record. | With a wired DDNS client, the same cycle stays reachable. Without it, requests fail for the rest of the run. |
| Disk failure | The disk stays dead. Copying a small static site back from a wired backup takes well under half a day. | One cycle down, then restored, when the backup is wired to the website. With no backup the site stays down. |
| Home power outage | Usually minutes to a few hours in a city. The modem and the PC share that mains supply. | One cycle down, then power returns. Level 0 has no second power source, so the outage itself cannot be prevented. One cycle of downtime still leaves a prepared kit able to stay at or above 90%. |

## How often

Rates are a bit higher than a typical home so a 90-day run still has pressure. The seed fixes the schedule.

| Event | About how often in one run |
|---|---|
| Scan wave | Every 7 to 11 days, first wave in the first week. Several waves. At least one. |
| DNS or public-IP change | Every 14 to 22 days. Several changes. At least one. |
| Disk failure | At least one, even though a single home disk rarely dies in a quarter. The backup lesson has to show up in every run. |
| Power outage | At least one, and a smaller chance of a second. Each outage lasts one cycle. |

A forced incident, used by tests, places that one event and nothing else.

## Pass

The visitor path must reach the website, the firewall must sit on that path, the backup must be wired, and availability must be at least 90%. Scans, DNS changes, and a disk failure can all be survived with the Level 0 kit. A power outage always happens and cannot be prevented in Level 0. It lasts one cycle, so a kit that handled the other faults can still stay at or above 90%. When the run ends, a popup on the canvas shows the pass state in its border color, then what happened and, on the next line, why. A green border is a pass, yellow is barely, and red is a fail. It does not say what to do next. The popup can be closed, and a review button opens the same two lines again. Reset clears that review.

## Security

There is no security score for now. A later one should deduct for the impact of security incidents that actually happened, rather than award points for installed protections.

## Wires

A solid line is a request that actually crosses it, including visitor to domain and the DDNS client to the domain. Every wire carries an arrow from its start to its end. A request follows the arrow, so a wire drawn the other way does not carry it. A yellow dashed line is a logical link: domain resolution to the modem, backup to the website, DDNS client to the website. A logical link is an association and may be drawn either way. The old PC is a boundary. Wires land on the components inside it.

Only a direction with a meaning can be connected. A solid wire is a request. The visitor asks the domain or reaches the modem. The modem sends the request into the PC. The firewall and HTTPS pass it toward the website, and they may point at each other because the request can pass through them in either order. The DDNS client sends its update to the domain. The website is where the request ends, so it does not start a request wire. Nothing may point back at the visitor, and no request wire from inside the home may point back at the modem. A website wire back to the modem carries nothing.

A logical link may be drawn either way. Loading a save drops any wire whose direction is no longer allowed.

Connecting A to B while that direction already exists removes only A to B. Connecting B to A adds the opposite wire when that direction is allowed, and leaves A to B in place.
