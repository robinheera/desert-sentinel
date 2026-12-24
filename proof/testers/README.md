# Testers

Five people who are not on our team have tested Desert Sentinel on their own phones. Two tested it for Milestone 3, and again after our changes. [Three new people](#third-round-23-december-three-new-people) tried it on 23 December.

The first two looked at alerts on the map, sent a test report through our form and turned on alerts. Tester 2, the civil engineer, tried it while on a video call with us. Both agreed that we can use their answers and screen recordings in this project without their names, so names, phone numbers and faces are left out. **Test video:** [watch it on YouTube](https://www.youtube.com/watch?v=85sOlbf6y2E). It shows the site as they tested it, before the changes we made from their feedback (see [What we learned](#what-we-learned)).

## Who they are, in their own words

**Tester 1:** "My father owns a garage shop in Madinat Zayed in the Al Dhafra region, and I regularly travel across the UAE to Sharjah, Ras Al Khaimah, and other emirates to collect car parts. Having grown up in Al Dhafra, I feel a personal duty to help protect our desert from illegal dumping, unauthorized digging, and other harmful activities."

**Tester 2:** "I am a civil engineer currently working on a project in Al Dhafra, where tracking land activity and distinguishing authorized earthworks from illegal excavation or construction waste dumping is essential. Because desert areas are so vast, unauthorized digging and sand removal can easily go unnoticed without consistent monitoring."

## Their answers

| Question | Tester 1 | Tester 2 |
|---|---|---|
| Could you see what changed at an alert from the Before and After pictures? | Partly | Partly |
| Did you manage to send the test report? | Yes | Yes |
| Did you manage to turn on alerts? | Yes | Yes |
| What was confusing or hard? | Nothing, everything was easy to understand | Nothing, everything was easy to understand |
| From 1 to 5, how useful would this be for you or people you know? | 3 | 3 |
| Can we use your answers and recording in our hackathon project, without your name? | Yes | Yes |

## What was most useful, in their own words

**Tester 1:** "Being able to report dumped waste or illegal digging right away by pinning my GPS location, selecting the type of damage, and getting a ready-to-send report to share directly on MS forms made reporting simple and fast. Turning on area alerts around Madinat Zayed also helps me stay aware of new satellite-flagged ground changes nearby."

**Tester 2:** "Using the Alert map alongside the before-and-after satellite comparison slider made it straightforward to inspect flagged ground changes, filter by confidence level, and verify whether a site showed actual digging or a false alarm. Having towns and farms automatically excluded also keeps the map focused strictly on real desert disturbances"

## What they would change

Summarised by our team from what each tester told us:

- **Tester 1** asked why the AI can't check the unchecked alerts itself, using the alerts the team has already checked, and show them as "flagged by AI, not confirmed by the team", asking people to help check them. They also asked what happens if waste was there when the satellite saw it but has been cleared since.
- **Tester 2** said the concept is good but the execution is a bit weak, and that the compare view needs refinement.

Both gave a usefulness score of 3 out of 5 because they weren't sure how it helps in daily life.

## Their test reports

Both test reports reached the team's Microsoft Form on 15 December. They arrived anonymous (no name or email), each with a link that opens the alert on the map. Each took under half a minute in the form (20 and 4 seconds), because the website writes the report and they only had to paste it. They say TEST, so the team doesn't treat them as real damage.

| | Alert | Type they picked | Details |
|---|---|---|---|
| Report 1 | [Liwa edge, 23.07384, 53.80969](https://robinheera.github.io/desert-sentinel/#map/23.07384,53.80969) | Dumped waste | test |
| Report 2 | [Madinat Zayed outskirts, 23.67360, 53.63005](https://robinheera.github.io/desert-sentinel/#map/23.67360,53.63005) | Digging or sand removal | TEST |

## What we learned

| From the testers | What we changed |
|---|---|
| Both found nothing confusing, sent a test report and turned on alerts. | Kept the report and alert steps as they are. |
| Both could only partly see the change in the before and after pictures, and Tester 2 said the compare view needs refinement. | Done on 15 December: tapping an alert's pictures now opens them large, flicking between before and after, with Before and After buttons to hold either one. |
| Both scored usefulness 3 out of 5, unsure how it helps in daily life. | Done on 15 December: the home page now has a "Who it helps" section for inspectors, landowners, and residents and desert visitors. |
| Tester 1 asked for unchecked alerts to be checked by AI and shown as "flagged by AI, not confirmed by the team". | Done on 15 December: an alert the team hasn't checked now shows the AI's own check, for example "AI check: Digging. Learned from our team's checks. We check it when we can." The AI is a classifier trained on the team's 49 checked alerts. Each pipeline run learns from all the team's checks so far and checks every alert again, so the map keeps working when the team is busy. Below it, "Been here? Tell us what's there" lets people who have been there correct it. |
| Tester 1 asked what happens if the waste is cleared later. | Done on 15 December: anyone can now report "Cleared now" on an alert, including ones the team has confirmed, so the team knows to look again. |

After the tests we also made the site easier for the people it is for. Every number now has a one-line explanation in plain words, and areas are also given in football pitches. The "confidence" that Tester 2 filtered by is now called **change strength**, which is what it measures. The map shows a 3-step guide on the first visit, and on an iPhone the steps to add the app show straight away.

## Second round, 18 December: after our changes

We showed both testers the new version on 18 December, with the changes in the table above. Both now rate its usefulness **4 out of 5**, up from 3 on 15 December.

| How useful is it, from 1 to 5? | Tester 1 | Tester 2 |
|---|---|---|
| 15 December, the version in the test video | 3 | 3 |
| 18 December, the new version | 4 | 4 |

## Third round, 23 December: three new people

Three more people who are not on our team tried the live website on their own phones. All three had travelled to Liwa for the festival. They tried the map and a report, and all three turned on phone alerts when we asked them to. This was the version that was online before the new look.

| How useful is it, from 1 to 5? | Tester 3 | Tester 4 | Tester 5 |
|---|---|---|---|
| 23 December | 4.5 | 4.5 | 4 |

That is **4.3 out of 5** on average. They told us that everything felt seamless and explained itself, and that nothing was confusing. This is our summary of what they said, not a quote.

All three agreed that we can use their answers without their names.
