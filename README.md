Cricket_Auction

This is a cricket auction website created for my self. me and my friends got an idea of conducting cricket auction at our ground. But it is time taking process so I thought before coming to the ground the auction should be completed in the online 

Rules and Regulations:

Initial purse: ₹5,000 per team
Default player base price: ₹50 (editable per player)
Minimum bid increment: ₹20
Captains are separate from auction squads
Dynamic number of teams
Google and email/password sign-in through Firebase Authentication
Spectators can view using a room link (read-only)
Unsold players return in admin-started rounds
Teams must reserve enough money for every remaining squad slot

Stack

Node.js + Express
MongoDB + Mongoose
Socket.IO
Firebase Authentication

## Important squad-size rule
For `N` selected players and `T` teams, each team receives `floor(N / T)` auction slots. The remainder is automatically designated as shared player(s), outside team ownership. With exactly two teams and one remainder, this is the two-sider. For more teams or a larger remainder, the remainder becomes a shared-player pool. Captains do not count toward squad size.

This is an explicit, predictable interpretation of the automatic two-sider rule. If you want the extra player chosen randomly rather than by selection order, change the planner before the UI is built.

