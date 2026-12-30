CREATE TABLE `duels` (
	`id` text PRIMARY KEY NOT NULL,
	`a` text,
	`b` text,
	`state` text NOT NULL,
	`rev` integer NOT NULL,
	`deadline` integer NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `duels_a` ON `duels` (`a`);--> statement-breakpoint
CREATE INDEX `duels_b` ON `duels` (`b`);--> statement-breakpoint
CREATE INDEX `duels_expires` ON `duels` (`expires`);--> statement-breakpoint
CREATE TABLE `presence` (
	`id` text PRIMARY KEY NOT NULL,
	`avatar` text NOT NULL,
	`busy` integer NOT NULL,
	`seen` integer NOT NULL,
	`sent` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `presence_seen` ON `presence` (`seen`);