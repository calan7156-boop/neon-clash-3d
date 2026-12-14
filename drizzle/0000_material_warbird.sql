CREATE TABLE `packets` (
	`code` text NOT NULL,
	`seat` integer NOT NULL,
	`seq` integer NOT NULL,
	`body` text NOT NULL,
	PRIMARY KEY(`code`, `seat`, `seq`),
	FOREIGN KEY (`code`) REFERENCES `rooms`(`code`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `rooms` (
	`code` text PRIMARY KEY NOT NULL,
	`host` text NOT NULL,
	`guest` text,
	`host_seen` integer NOT NULL,
	`guest_seen` integer NOT NULL,
	`created` integer NOT NULL
);
