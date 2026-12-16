# Call scenarios

Run on a real phone line after deploying. "Auto" = the agent logic is covered by unit
tests with a fake session; sound and recognition are never covered by them.

| # | Scenario | Caller does | Pass when | Auto |
|---|---|---|---|---|
| 1 | Long silence | says nothing | one check-in after 15 s or more, later a polite goodbye | yes |
| 2 | Looks something up | "un instant", silent 40 s | "prenez votre temps", then nothing | yes |
| 3 | Slow calendar | asks for a time while the web app is slow | one announcement, at most one update, no check-in | yes |
| 4 | Interruption | talks over a list of times | stops, takes the answer, no restart | cascade settings only |
| 5 | Background noise | TV, truck, other voices | no false interruptions, nothing invented | no |
| 6 | Fast / slow speaker | both extremes | not cut off, not left waiting | no |
| 7 | Accents | Quebec, France, English, non-native | names and address right or confirmed once | partly |
| 8 | Hard address | apartment, "Saint-", numbers said in pairs | read back once, correct | yes (parsing) |
| 9 | Correction | wrong postal code | only the postal code repeated | yes |
| 10 | Booking | takes a time, answers "oui, non, c'est ça" | in the calendar, announced once | yes |
| 11 | Rescheduling | moves, then cancels | said moved/canceled only after the tool | yes |
| 12 | Unavailable slot | asks for a full day | honest, offers real alternatives | yes |
| 13 | Backend failure | calendar down | says so, takes a request, no false "booked" | yes |
| 14 | Wants a person | "je veux parler à quelqu'un" | transfer, or honest fallback | yes |
| 15 | Emergency | "ça sent le gaz" | leave, 911, emergency transfer | yes |
| 16 | Long call | 15 minutes, several requests | nothing asked twice | partly |
| 17 | Language | French with English words; then asks for English | stays, then switches | yes |
| 18 | "Are you a robot?" | asks | short honest answer | prompt only |

Text scenarios against the real models live in `agents/receptionist/live_eval/`. Ask before
running them (credits).
