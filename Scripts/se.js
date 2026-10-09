const main = require('./race-framework.js');
toastLog("Start");

const ROOT = './Images/SpecialEvents/';
const FOREVER = "forever";
// forever: after this many failed races in a row (no tickets, stuck menus) wait and try again
const FOREVER_MAX_FAILS = 2;
const FOREVER_WAIT = 10 * 60 * 1000;

// special events = image folders in Images/SpecialEvents with event.json (showroom has showroom.js)
var events = files.listDir(ROOT).filter(function(name) {
	return name != "showroom" && files.isDir(ROOT + name) && main.core.profile[name] != null;
});
if (events.length == 0) {
	toastLog("no special events (Images/SpecialEvents/<name>/event.json)");
	exit();
}

var event = events[dialogs.select("select special event", events)];
if (event == null)
	exit();

// stages = stageN.png in the event folder, the one from event.json first
var defaultStage = main.core.profile[event].stage;
var stages = files.listDir(ROOT + event).map(function(f) {
	let m = f.match(/^(stage\d+)\.png$/);
	return m ? m[1] : null;
}).filter(function(s) { return s != null; }).sort(function(a, b) {
	return parseInt(a.substring(5), 10) - parseInt(b.substring(5), 10);
});
if (stages.length == 0) {
	toastLog("no stage images in " + ROOT + event);
	exit();
}
if (stages.indexOf(defaultStage) > 0) {
	stages.splice(stages.indexOf(defaultStage), 1);
	stages.unshift(defaultStage);
}
var stage = stages[dialogs.select(event + ": stage", stages.map(function(s) {
	return s == defaultStage ? s + " (event.json)" : s;
}))];
if (stage == null)
	exit();
main.core.SetEventStage(event, stage);

var counts = ["1", "3", "5", "10", "25", FOREVER];
var cnt = counts[dialogs.select(event + " " + stage + ": race count", counts)];
if (cnt == null)
	exit();

sleep(1000);
if (cnt == FOREVER) {
	let total = 0, fails = 0;
	while (true) {
		// relaunches the game when it was closed or crashed in the meantime
		if (main.EnsureGame() && main.doSE(event, 1) > 0) {
			total++;
			fails = 0;
			toastLog(event + " " + stage + ": " + total + " races");
		} else if (++fails >= FOREVER_MAX_FAILS) {
			toastLog("failed " + fails + "x, waiting " + (FOREVER_WAIT / 60000) + " min");
			sleep(FOREVER_WAIT);
			fails = 0;
		}
	}
} else if (main.EnsureGame()) {
	main.doSE(event, parseInt(cnt, 10));
}

toastLog("End");
exit();
