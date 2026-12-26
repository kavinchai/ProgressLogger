import { Link } from "react-router-dom";
import "./PrivacyPolicy.css";

const CONTACT_EMAIL = "kavinchai00@gmail.com";

export default function PrivacyPolicy() {
	return (
		<div className="privacy-page">
			<Link to="/" className="privacy-home">
				Progress Logger
			</Link>

			<h1 className="privacy-title">Privacy Policy</h1>
			<p className="privacy-date">Effective December 25, 2026</p>

			<p>
				This policy explains what Progress Logger collects, why, and the choices
				you have. It covers the Progress Logger website and iOS app.
			</p>

			<h2>What we collect</h2>
			<ul>
				<li>
					<strong>Account details:</strong> your username, email address and
					password. Passwords are stored only as a one-way hash. If you use Sign
					in with Apple, we store the ID Apple gives us for your account instead
					of needing a password.
				</li>
				<li>
					<strong>What you log:</strong> workouts (exercises, sets, reps and
					weights), meals (what you ate, where it came from, calories and
					protein), body weight and daily steps.
				</li>
				<li>
					<strong>Settings:</strong> your goals and sharing choices. Your weight
					unit, theme and Face ID unlock setting are saved only on your device.
				</li>
				<li>
					<strong>Claude integration:</strong> an API key, only if you create
					one.
				</li>
				<li>
					<strong>Apple Health:</strong> daily steps and body weight, only if
					you connect it in the iOS app.
				</li>
				<li>
					<strong>Notifications:</strong> a device token from Apple, only if you
					allow notifications in the iOS app.
				</li>
				<li>
					<strong>Crash reports:</strong> the error and app version when a page
					crashes, unless you turn them off.
				</li>
			</ul>
			<p>
				We don&apos;t collect your location, contacts or advertising
				identifiers. The website counts page views with Vercel Web Analytics,
				which doesn&apos;t use cookies or identify you.
			</p>

			<h2>How we use it</h2>
			<p>
				Only to run Progress Logger: storing and showing your logs, working out
				your stats and personal records, and showing your lifts and workout days
				to friends you accept. We don&apos;t sell your data, show ads or track
				you across other apps and websites.
			</p>

			<h2>What other people can see</h2>
			<p>
				Only friends you accept. Anyone who knows your exact username can send
				you a friend invite, which you can accept or decline. Once you&apos;re
				friends, they see your username, exercise names and best lifts on the
				leaderboard (<em>Show my lifts to friends</em>) and the days you trained
				on the calendar (<em>Show my calendar to friends</em>). You can turn
				either off, or remove a friend, at any time. Your weight, meals,
				calories and steps are never shared.
			</p>

			<h2>Blocking and reporting</h2>
			<p>
				You can block anyone: they can no longer find you or invite you. If you
				report someone, we keep the report (who reported whom, the reason and
				when) and email it to us so we can review it; the person isn&apos;t
				told. Reports are deleted along with either account.
			</p>

			<h2>Claude integration</h2>
			<p>
				If you create an API key and connect it to Claude, Claude can read and
				update your Progress Logger data on your behalf. Anthropic&apos;s
				privacy policy covers how it handles your conversations. Generating a
				new key in Settings › Integrations replaces the old one.
			</p>

			<h2>Apple Health</h2>
			<p>
				The iOS app can import your daily step count and body weight from Apple
				Health, only if you connect it in Settings › Integrations. It reads
				these two kinds of data and nothing else, and never writes to Apple
				Health. Data is imported when you tap Connect or Sync Now. Steps and new
				weigh-ins also update when you open or refresh the app, each only if you
				turn on its automatic updates. Imported steps and weights are saved to
				your account like the ones you log yourself, so they appear on the
				website too. Health data is never used for advertising and never shared
				with or sold to anyone. To stop the import, turn off Progress Logger in
				the iPhone Settings app under Privacy &amp; Security › Health.
			</p>

			<h2>Sign in with Apple</h2>
			<p>
				In the iOS app you can sign in with your Apple ID. Apple gives us an ID
				that identifies you to Progress Logger and, the first time you sign in,
				your first name and email address if you choose to share them. If you
				choose Hide My Email, we get a private relay address that forwards to
				your real one. We use your first name only to suggest a username and
				don&apos;t store it. We store the Apple ID and a token from Apple that
				lets us end the Apple sign-in. When you delete your account, we ask
				Apple to revoke Progress Logger&apos;s access. You can also stop using
				Sign in with Apple for Progress Logger in the iPhone Settings app under
				your name › Sign-In &amp; Security › Sign in with Apple.
			</p>

			<h2>Face ID unlock</h2>
			<p>
				If you turn on Unlock with Face ID in Settings › Security, the iOS app
				asks for Face ID (or Touch ID, or your passcode) when you open it. Face
				ID is handled entirely by your iPhone: Progress Logger only learns
				whether it succeeded, and never sees or stores your face data.
			</p>

			<h2>Notifications</h2>
			<p>
				If you allow notifications in the iOS app, we store a device token from
				Apple so we can tell you when someone invites you or accepts your
				invite. The notification goes through Apple's push service and only says
				who it's from. Turn them off in Settings › Notifications or in the
				iPhone Settings app; signing out or deleting your account removes the
				token.
			</p>

			<h2>Crash reports</h2>
			<p>
				If a page crashes while you&apos;re signed in, the app sends us a report
				so we can fix it: the error, the page and place in our code it came
				from, the app version, and your iOS version or browser. It doesn&apos;t
				include your username or email, or your weight, meals, workouts or
				steps, and we don&apos;t record whose report it was. Reports are emailed
				to us through Resend. Turn them off on each device in Settings › Crash
				Reports.
			</p>

			<h2>Where your data is stored</h2>
			<p>
				Progress Logger&apos;s server and database are hosted by Railway, and
				the website by Vercel. The website and app load the Inter font from
				Google Fonts, which receives your IP address. If you reset your
				password, the code is emailed through Resend, which receives your email
				address. All traffic is encrypted with HTTPS.
			</p>

			<p>
				The server keeps short activity logs so we can find and fix problems:
				the time, your username and what you did, sometimes with the value you
				saved, such as your weight or step count. They&apos;re stored by Railway
				and erased within 30 days.
			</p>

			<h2>Keeping and deleting your data</h2>
			<p>
				We keep your data while your account exists. Entries you delete stay
				recoverable with Undo for up to 30 days, then are erased.
			</p>
			<p>
				You can delete your account at any time in{" "}
				<strong>Settings › Account › Delete account</strong>. This immediately
				and permanently removes your account and everything you logged. Copies
				in our daily backups are erased when those backups expire, normally
				after 30 days and never more than 90. Server logs that mention you are
				erased within 30 days.
			</p>

			<h2>Children</h2>
			<p>Progress Logger isn&apos;t intended for children under 13.</p>

			<h2>Changes</h2>
			<p>
				If this policy changes, we&apos;ll update it here and change the
				effective date above.
			</p>

			<h2>Contact</h2>
			<p>
				Questions or requests about your data:{" "}
				<a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
			</p>
		</div>
	);
}
