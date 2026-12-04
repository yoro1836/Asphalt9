// The MIT License
//
// Copyright © 2023 Gizatullin Azamat (monopo@list.ru)
//
// Permission is hereby granted, free of charge, to any person obtaining a copy of this
// software and associated documentation files (the “Software”), to deal in the Software
// without restriction, including without limitation the rights to use, copy, modify, merge,
// publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to
// whom the Software is furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all copies or
// substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR 
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, 
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE 
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER 
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, 
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN 
// THE SOFTWARE.

const profile = require('./profile.js');
const presets = require('./presets.js');
const navigations = require('./Navs/navigations.js');
const prcDigits = require('./prc-digits.js');
var _core = {};

loadEventProfiles();
_core.profile = profile;
_core.timers = storages.remove('timers');
_core.timers = storages.create('timers');
_core.threshold = 0.90;
_core.fixOrientation = profile.fixOrientation;
_core.saveStat = true;

_core.A9State = function(img) {
    let res = a9State(img);
    //console.log(res.CurrentStage);
	return res
}

_core.EnableStat = function() {
    _core.saveStat = true;
}

_core.DisableStat = function() {
    _core.saveStat = false;
}

_core.ClosePopups = function() {
    toastLog("ClosePopups");
	return closePopups();
}

_core.CheckPixel = function(img, point) {
    return checkPixel(img, point);
};

_core.Click = function(point) {
	clickPixel(point);
}

_core.Press = function(point, duration) {
    press(point.x, point.y, duration)
}

_core.ClickPixelByName = function(pixelName) {
	clickPixelByName(pixelName);
}

_core.ImagesClicker = function(img, folder, region) {
    return imagesClicker(img, folder, region);
}

_core.ImageClicker = function(img, folder, fileName, region, threshold) {
    return imageClicker(img, folder, fileName, region, threshold);
}

_core.ImageFinder = function(img, folder, fileName, region, threshold)
{
    return imageFinder(img, folder, fileName, region, threshold);
};

_core.ImageFinderEx = function(img, template, region)
{
    return imageFinderEx(img, template, region);
};

_core.ImagesFinder = function(img, folder, region)
{
	return imagesFinder(img, folder, region);
};

_core.ImagesFinderEx = function(img, template, region)
{
    return imagesFinderEx(img, template, region);
};

_core.GetFolderImages = function(folder) {
    return getFolderImages(folder);
};

_core.SleepX = function(duration) {
	sleepX(duration);
};

_core.WaitX = function(duration) {
    waitX(duration);
};

_core.SelectTab = function(num) {
	selectTab(num);
};

_core.SelectMP = function(mpCorner, mpNum, league) {
	var pixel = profile["mp"+mpNum+"_league_marker_"+league];
    if (pixel != null)
        click(pixel.x + mpCorner.x, pixel.y + mpCorner.y);
};

_core.SelectDailyEvent = function(eventName) {
    console.log("SelectDailyEvent " + eventName);
    startTimer(eventName);    
    while(elapsedSeconds(eventName) < 45) {
        let imgfRes = imageFinder(null, './Images/DailyEvents/', eventName + ".png", 'b50');
        if (imgfRes.result) {
            clickPixel(imgfRes.position_center);
            sleepX(1500);

            imgfRes = imageFinder(null, './Images/Interface/', "de_enter.png", 'b35');
            if (imgfRes.result) {
                clickPixel(imgfRes.position_center);
                sleepX(2500);
            }
            
            return true;
        } else {    
            swipe(1450, 900, 1100, 900, 500);
            sleepX(500);
        } 
    }
    return false;
}

_core.SelectSpecialEvent = function(eventName, stage) {
    startTimer(eventName);    
    while(elapsedSeconds(eventName) < 45) {

        let imgfRes = bestImageFinder('./Images/SpecialEvents/'+eventName+'/' + stage + ".png", 't60', 0.90);
        if (imgfRes.result) {
            //console.log({imgfRes});
            clickPixel(imgfRes.position_center);
            sleepX(2500);

            //imgfRes = imagesFinder(null, './Images/Next/');
            //if (imgfRes.result) {
            //    clickPixel(imgfRes.position_center);
            //    sleepX(2500);
            //}
            click(2000, 950);
            sleepX(500);

            return true;
        } else {    
            //console.log('shift');
            swipe(1400, 900, 1000, 900, 500);
            sleepX(400);
        } 
    }
    return false;
}

_core.SelectCar = function(preffered) {
	let img = captureScreen();
	let rankPos = imagesFinder(img, './Images/Garage/', preffered)
	if (rankPos.result) {
		clickPixel(rankPos.position_center);
        return true;
	}
    if (img != null)
	   img.recycle();
    return false;
}

_core.GetLeague = function(img, mpCorner, mpNum) {

    if (mpCorner == null)
        return "unranked";

	if (LeagueChecker(img, mpNum, mpCorner, "unranked"))
        return "unranked";

    if (LeagueChecker(img, mpNum, mpCorner, "bronze"))
        return "bronze";

    if (LeagueChecker(img, mpNum, mpCorner, "silver"))
        return "silver";

    if (LeagueChecker(img, mpNum, mpCorner, "gold"))
        return "gold";

    if (LeagueChecker(img, mpNum, mpCorner, "platinum"))
        return "platinum";

    if (LeagueChecker(img, mpNum, mpCorner, "legend"))
        return "legend";

    return "unranked";
}

_core.DetectMPTopLeftCorner = function(mpNum, img)
{
    return detectMPTopLeftCorner(mpNum, img);
}

_core.GarageSelectLeague = function(mpNum, league) {
	let nextLeague = "silver";
	switch(league) {
		case "silver": nextLeague = "gold"; break;
		case "gold": nextLeague = "platinum"; break;
		case "platinum": nextLeague = "legend"; break;
		case "legend": nextLeague = "bronze"; break;
		default: nextLeague = "silver"; break;
	}
    let pixelName = "mp"+mpNum+"_league_selector_"+nextLeague;
    console.log(pixelName);
	clickPixelByName(pixelName);
}

_core.GarageSelectCar = function(currentLeague, preset, direction, forceMode) {
    //console.log("GarageSelectCar " + currentLeague);
    let dir = direction || "left";
    let isMP = currentLeague != null;
    let skipedCars = [];
    let img = null;
    try 
    {
        let cars = null;
        if (currentLeague != null) {
            cars = getLeagueCars(currentLeague, preset);
        } else {
            cars = preset;
        }

        let startTime = new Date().getTime();
        let nowTime = new Date().getTime();
        while((nowTime - startTime) < (3 * 60* 1000)) {
            nowTime = new Date().getTime();

            img = captureScreen();
            let carHash = getCarHash(img);
            isBlackListed = profile.car_black_list != null && profile.car_black_list.includes(carHash)
            let canGo = carCanGo(img);
            let included = skipedCars.includes(carHash);
            let alreadySeen = !isMP || (isMP && included);
            //console.log('carHash: ' + carHash + ' ' + isBlackListed);
            if (!isBlackListed && (canGo || (forceMode && checkPixel(img, profile.car_skip) && alreadySeen)))
            {    
                let currCarStar = getCarStar(img);
                let currCarClass = getCarClass(img);
                //console.log(currCarClass + currCarStar);
                for (let i = 0; i < cars.length; i++) {
                    let car = cars[i];
                    if (currCarClass == car[0])
                    {
                        if (currCarStar >= parseInt(car[1], 10))
                        {
                            return true;
                        }
                    }
                }
            }
            if (!included)
                skipedCars.push(carHash);
            //prev car
            clickPixelByName("car_shift_" + dir);
            sleep(profile.car_switch_speed);
        }        
        return false;
    }
    finally
    {
        //if (_img != null)
        //    _img.recycle();

        if (img != null)
            img.recycle();
    }
}

_core.SignClicker = function(signSet, routeRegion, img) {
    return signClicker(signSet, routeRegion, img);
}

_core.PressNitro = function() {
    pressNitro();
}

_core.PressBrake = function(duration) {
    pressBrake(duration);
}

_core.StartTimer = function(timerName) {
    startTimer(timerName);
}

_core.ElapsedSeconds = function(timerName) {
    return elapsedSeconds(timerName);
}

_core.Elapsed = function(timerName) {
    return elapsed(timerName);
}

_core.ParseNavigation = function(nav) {
    return parseNavigation(nav);
}

_core.GetTrackPercentMatrix = function(img) {
    return getTrackPercentMatrix(img);
}

_core.SavePercentSample = function(img, percent) {
    let p = profile.prc_digits;
    files.ensureDir(p.record_dir);
    let clip = images.clip(img, p.x - 20, p.y - 4, 120, 50);
    images.save(clip, p.record_dir + Date.now() + "_" + percent + ".png");
    clip.recycle();
}

_core.SelectRouteNum = function(pos) {
    return selectRouteNum(pos);
}

_core.GetCarStar = function(img) {
    return getCarStar(img);
}

_core.GetCarClass = function(img) {
    return getCarClass(img);
}

_core.Kill = function() {
    return KillA9();
}

_core.Quit = function() {
    return QuitA9();
}
_core.Start = function() {
    return StartA9();
}

_core.Restart = function() {
    if (!QuitA9())
      KillA9();
    else
      sleepX(1000*60);
    StartA9();
}

_core.RestartWithTimeout = function(duration) {
    RestartWithTimeout(duration);
}

_core.SwitchAppTo = function(appName) {
    switchAppTo(appName)
}
_core.HideStatusBarTrix = function() {
    hideStatusBarTrix();
}
_core.Enable = function(fn) {
    enable(fn);
}

_core.Disable = function(fn) {
    disable(fn);
}

module.exports = _core;

//================================================
function a9State(img) {
	let state = {};
    state.CurrentStage = "unknow";    
    state.TabSelected = 0;

	if (checkPixel(img, profile.race_marker1) && checkPixel(img, profile.race_marker2)) {
		state.CurrentStage = "race";
        return state;
		//state.HasTouchdriveOn = checkPixel(img, profile.race_td_on);
		//SignsDetector(img);
	} else {
        //detect home icon
        state.HasHome = checkPixel(img, profile.home);
		//detect setup icon
        state.HasSetup = checkPixel(img, profile.setup) || state.HasHome;
		//detect back button
        state.HasBack = checkPixel(img, profile.back);// || (state.HasHeader && !state.HasHome && !state.HasSetup);
        //detect A tokens
		state.HasATokens = imageFinder(img, './Images/Interface/', "a_tokens.png", "t10").result  || state.HasHome;
		//detect Credit tokens
        state.HasCTokens = imageFinder(img, './Images/Interface/', "c_tokens.png", "t10").result  || state.HasHome;
        
        state.HasHeader = (state.HasATokens && state.HasCTokens && (state.HasBack || state.HasSetup)) || state.HasHome;

        //detect race loading screen
	    //state.HasRaceLoading = !state.HasHeader && (checkPixel(img, profile.race_loading) || checkPixel(img, profile.race_loading_lte));
        if (state.HasBack && state.HasATokens && state.HasCTokens && !state.HasSetup)
        {
            if (checkPixel(img, profile.daily_events_lobby)) {
                state.CurrentStage = "daily_events_lobby";
                //return state;
            } 

            if (imageFinder(img, './Images/Interface/', "car_selection.png", "tr35").result) {
                state.CurrentStage = "garage";
                return state;
            }

            if (checkPixel(img, profile.car_lobby_marker1) && checkPixel(img, profile.car_lobby_marker2)) {
                state.CurrentStage = "car_lobby";
                return state;
            } 

            if ((imageFinder(img, './Images/Interface/', "get_ready.png", "br30").result || imageFinder(img, './Images/Interface/', "play.png", "br30").result) 
                && imageFinder(img, './Images/Interface/', "rewards.png", "b30").result) {
                state.CurrentStage = "mp_lobby";
                //return state;
            } 
        } 
        //tabSelected
        if (!state.HasBack && state.HasATokens && state.HasCTokens && state.HasSetup)
        {
            state.CurrentStage = "home_page";
            //detect selected tab
            for (let i = 1; i <= 5; i++)
            {
                if (checkPixel(img, profile["tab"+i]))
                {
                    state.TabSelected = i;
                    //return state;
                }
            }
        }   

        //detect next buttons (ex. after race)
        let nextRes = imagesFinder(img, './Images/Next/', 'b50', 0.85);
        if (nextRes.result) {
            //console.log({nextRes});
            state.CurrentStage = "next";
            state.NextPos = nextRes.position_center;
            state.ImageName = nextRes.image_name;
            return state;
        }

        //popups detect
        let dlgRes = imagesFinder(img, './Images/Dialog/');
        if (dlgRes.result) {
            //state.HasDialog = true;
            state.CurrentStage = "dialog";
            return state;
        }
	}
	return state;	
};

function goHome(destination) {
    console.log("GoHome");
    if (!destination)
        destination = 'home_page';
    
    trixDone = false
    let img = null
    startTimer('goHome');
    while(elapsedSeconds('goHome') < 120) {
        img = captureScreen();
        let state = a9State(img);
        //toastLog(state.CurrentStage);
        console.log("#GoHome " + state.CurrentStage + " start:" + elapsedSeconds('goHome'));

        if (state.CurrentStage == destination || state.CurrentStage == 'home_page') {
            console.log("reach " + destination);
            return true;
        }

        if (state.HasBack)
        {
            console.log("GoHome2");
            if (destination == "home_page" && !state.HasSetup && state.HasHeader) 
                clickPixelByName("setup");
            else
                clickPixelByName("back");
            sleepX(500);
        }
        else if (state.CurrentStage == "next") {
            console.log("GoHome3");
            click(state.NextPos);
        } else {
            console.log("GoHome4");
            closePopups();
        }

        //stuck protection
        if (state.CurrentStage == "unknow") {
            if (elapsedSeconds('goHome') > 100) {
                images.save(captureScreen(), "./Images/Test/Out/stuck_"+Date.now()+'.png', "png", 100);
                toastLog("Restart");
                RestartWithTimeout('1m');
                main.WaitX('1m');
                return false;
            } else if (elapsedSeconds('goHome') > 60) {
                closePopups(); 
                sleep(1500); 
            } else if (elapsedSeconds('goHome') > 45 && !trixDone) {
                hideStatusBarTrix();
                trixDone = true;
            } else if (elapsedSeconds('goHome') > 20) {
                let sbRes = imageFinder(null, './Images/Interface/', "status_bar.png", 't10');
                if (sbRes.result) {
                    hideStatusBarTrix();
                    sleepX(2500);
                }
            }
        }

        sleepX(1500);
    }
    if (img != null)
        img.recycle();
};

function imageFinder(img, folder, fileName, region, threshold)
{
    //let _threshold = threshold != null ? threshold : _core.threshold;
	let res = { result: false, position: null, position_center: null, image_name: null };

    if (!folder)
        return res;

    let path = files.join(folder, fileName);
    if (!files.isFile(path))
        return res;

    let imgad = null;
    if (img != null)
        imgad = images.copy(img);
    else
        imgad = captureScreen();

    try {
        let template = images.read(path)
        let _region = region || getLocation(fileName);
        let _threshold = threshold || getTolerance(fileName) || _core.threshold
        let pos = null;
        if (_region) {
        	if (typeof _region === 'string') {
    		  _region = calcRegion(imgad, _region)
              //console.log(fileName);
              //console.log({_region});
    		}
            pos = images.findImageInRegion(imgad, template, _region.x, _region.y, _region.width, _region.height, _threshold);
        }
        else
            pos = images.findImage(imgad, template, {threshold: _threshold});    

        width = template.getWidth();
        height = template.getHeight();
        template.recycle();
        
        if(pos){
            if (_core.fixOrientation && device.width < imgad.width)
                pos = fixOrientationBug(pos, device.height, device.width);
        	res.result = true;
        	res.position = pos;
            res.position_center = {
                x: Math.round(pos.x + width/2), 
                y: Math.round(pos.y + height/2)
            };
            res.image_name = fileName;
            imgStat(res);
        } 
        return res;
    }
    finally {
        if (imgad != null)
            imgad.recycle();
    }
}

// Like imageFinder, but takes the most similar match instead of the first one above the threshold
// (findImage happily returns a near-identical neighbour, e.g. the "stage 5" card for "stage 6")
function bestImageFinder(path, region, threshold)
{
    let res = { result: false, position: null, position_center: null, image_name: null };
    let img = captureScreen();
    let template = images.read(path);
    if (!template)
        return res;
    try {
        let r = calcRegion(img, region);
        let found = images.matchTemplate(img, template, {
            threshold: threshold,
            region: [r.x, r.y, r.width, r.height],
            max: 5
        });
        let best = null;
        found.matches.forEach(function(m) {
            if (best == null || m.similarity > best.similarity)
                best = m;
        });
        if (best != null) {
            res.result = true;
            res.position = best.point;
            res.position_center = {
                x: Math.round(best.point.x + template.getWidth() / 2),
                y: Math.round(best.point.y + template.getHeight() / 2)
            };
            res.image_name = path;
        }
        return res;
    }
    finally {
        template.recycle();
    }
}

function imageFinderEx(img, template, region)
{
    let res = { result: false, position: null, position_center: null, image_name: null };

    if (!template)
        return res;

    // let imgad = null;
    // if (img != null)
    //     imgad = images.copy(img);
    // else
    //     imgad = captureScreen();

//    try {
        let tImg = template.img;
        let _region = region || getLocation(template.fileName);
        let _threshold = getTolerance(template.fileName) || _core.threshold
        let pos = null;
        if (_region) {
            if (typeof _region === 'string') {
              _region = calcRegion(img, _region)
              //console.log({_region})
            }
            //pos = images.findImage(img, tImg, {threshold: _core.threshold, region: _region});
            pos = images.findImageInRegion(img, tImg, _region.x, _region.y, _region.width, _region.height, _threshold);
            //console.log({pos})
            if (!insideRegion(_region, pos))
                return res;
        }
        else
            pos = images.findImage(img, tImg, {threshold: _threshold});    

        width = tImg.getWidth();
        height = tImg.getHeight();
        
        if(pos){
            if (_core.fixOrientation && device.width < img.width)
                pos = fixOrientationBug(pos, device.height, device.width);
            res.result = true;
            res.position = pos;
            res.position_center = {
                x: Math.round(pos.x + width/2), 
                y: Math.round(pos.y + height/2)
            };
            res.image_name = template.fileName;
            imgStat(res);
        } 
        return res;
    // }
    // finally {
    //     if (imgad != null)
    //         imgad.recycle();
    // }
}

function imagesFinder(img, folder, region, threshold)
{
	let res = { result: false, position: null, position_center: null, image_name: null };

    if (!folder)
        return res;

    let list = getFolderImages(folder);
    let len = list.length;
    if(len > 0){
        let imgad = null;
        if (img != null)
            imgad = images.copy(img);
        else
            imgad = captureScreen();

        try {
            list.sort();
            for(let i = 0; i < len; i++){
                let fileName = list[i];
                //if (fileName.toLowerCase().endsWith(".png") || fileName.toLowerCase().endsWith(".jpg"))
                //{
                	res = imageFinder(img, folder, fileName, region, threshold);
                    if(res.result){
                        return res
                    }  
                //}
            }
        }
        finally {
            if (imgad != null)
                imgad.recycle();
        }
    }
    return res
};

function imagesFinderEx(img, templates, region)
{
    let res = { result: false, position: null, position_center: null, image_name: null };

    if (!templates || templates.length == 0)
        return res;

    for(let i = 0; i < templates.length; i++){
        //console.log(i +': '+ templates[i].fileName);
        res = imageFinderEx(img, templates[i], region);
        if(res.result){
            return res
        }  
    }
    
    return res
};

function getFolderImages(folder) 
{
    return files.listDir(folder, function(name){
        return (name.endsWith(".png") || name.endsWith(".jpg")) && files.isFile(files.join(folder, name));
    });
}

function getLocation(filename)
{
    const regex = /@[tb]?[rl]?\d+/gi;
    const regex2 = /@[tbrl]{1,2}\d{1,2}/gi;
    var matches = filename.match(regex);
    if (matches){
      matches = matches[0].match(regex2);
      if (matches)
        return matches[0].substring(1);
    }
    return null;
}

function getTolerance(filename)
{
    const regex = /~\d{2}/gi;
    var matches = filename.match(regex);
    if (matches){
        return parseFloat("0." + matches[0].substring(1));
    }
    return null;
}

function insideRegion(region, pos) {
    if (region == null || pos == null)
        return false;

    if (pos.x >= region.x && pos.x <= region.x + region.width)
        if (pos.y >= region.y && pos.y <= region.y + region.height)
            return true;
    return false;    
}
/*
function calcRegion(location) {
	let res = { x: 0, y: 0, width: profile.screen_width - 1, height: profile.screen_height - 1 };

	let locPercent = parseInt(location.match(/\d+/));
	let xp = profile.screen_width * locPercent / 100;
	let yp = profile.screen_height * locPercent / 100;

	if (location.indexOf("t") !== -1) {
		res.height = yp;
	}

	if (location.indexOf("b") !== -1) {
		res.y = profile.screen_height - yp;
		res.height = yp - 1;
	}

	if (location.indexOf("l") !== -1){
		res.width = xp;
	}

	if (location.indexOf("r") !== -1){
		res.x = profile.screen_width - xp;
		res.width = xp - 1;
	}
	//console.log(res);
	return res;
}*/

function calcRegion(img, location) {
    let res = { x: 0, y: 0, width: img.width - 1, height: img.height - 1 };

    let locPercent = parseInt(location.match(/\d+/));
    let xp = img.width * locPercent / 100;
    let yp = img.height * locPercent / 100;

    if (location.indexOf("t") !== -1) {
        res.height = yp;
    }

    if (location.indexOf("b") !== -1) {
        res.y = img.height - yp;
        res.height = yp - 1;
    }

    if (location.indexOf("l") !== -1){
        res.width = xp;
    }

    if (location.indexOf("r") !== -1){
        res.x = img.width - xp;
        res.width = xp - 1;
    }
    //console.log(res);
    return res;
}

function pressNitro()
{
    //console.log("pressNitro");
    click(profile.golden_point.x, profile.golden_point.y);
}
//------
function pressBrake(duration) 
{
    //console.log("pressBrake " + duration);
    if (duration > 0) {
        press(profile.screen_width * 1 / 5, profile.screen_height / 2, duration);
    } else {
        press(profile.screen_width * 1 / 5, profile.screen_height / 2, 40);
    }
}

function sleepX(duration) {
	let extender = profile.sleep_extender || 0;
    if (typeof duration === 'string' || duration instanceof String) {
        let ms = toMS(duration);
        sleep(ms + extender);
    } else {
        sleep(duration + extender);
    }
}

function waitX(duration) {
    let _duration = 0;
    let extender = profile.sleep_extender || 0;
    if (typeof duration === 'string' || duration instanceof String) {
        let ms = toMS(duration);
        _duration = ms + extender;
    } else {
        _duration = duration + extender;
    }
    //let uniqueId = Date.now().toString(36) + Math.random().toString(36).substring(2);
    let uniqueId = "waitX"+duration;
    startTimer(uniqueId);    
    while(elapsed(uniqueId) < _duration) {
        let left = _duration - elapsed(uniqueId);
        
        if (left > 5000)
            toast(msToTime(left));

        if (left > 1000 * 60) {
            sleep(1000 * 60);
        } else {
            sleep(1000 * 10);
        }
    }
}

function checkPixel(img, point) {
    let threshold = 0;
    if (point && point.diff)
        threshold = point.diff
	return images.detectsColor(img, point.color, point.x, point.y, threshold);
};

function clickPixel(point) {
	click(point.x, point.y);
}

function clickPixelByName(pixelName) {
    let point = profile[pixelName];
    if (point != null)
        clickPixel(point);
}

function imagesClicker(img, folder, region) {
    let res = imagesFinder(img, folder, region)
    if (res.result) {
        clickPixel(res.position_center);
    }
    return res.result;
}

function imageClicker(img, folder, fileName, region, threshold) {
    let res = imageFinder(img, folder, fileName, region, threshold)
    if (res.result) {
        clickPixel(res.position_center);
    }
    return res.result;
}

function closePopups()
{
	console.log("closePopups");

	//catch daily goals claims
	let claimRes = imageFinder(null, './Images/Interface/', "claim_goals.png", 'r30');
    if (claimRes.result) {
        let startTime = new Date().getTime();
        let nowTime = new Date().getTime();
    	let hasClaim = true;
        let swipeCounter = 0;
        while(hasClaim && (nowTime - startTime) < 45*1000) {
        	nowTime = new Date().getTime();

        	claimRes = imageFinder(null, './Images/Interface/', "claim_goals.png", 'r30');
        	if (claimRes.result) {
        		clickPixel(claimRes.position_center);
				sleepX(1500);
                swipeCounter = 0;
            } else {    
				swipe(1700, 600, 1700, 750, 300);
                swipeCounter++;		
        	} 

            if (swipeCounter > 5)
                hasClaim = false;
        }
    }

	let adRes = imagesFinder(null, './Images/AdClosers/')
	if (adRes.result) {
		clickPixel(adRes.position_center);
        //console.log("ad close [" + adRes.position_center.x + "," + adRes.position_center.y + "]");
		return true;
	}

	let dlgRes = imagesFinder(null, './Images/Dialog/')
	if (dlgRes.result) {
        //console.log("dialog close [" + adRes.position_center.x + "," + adRes.position_center.y + "]");
		clickPixel(dlgRes.position_center);
		return true;
	}

    let sbRes = imageFinder(null, './Images/Interface/', "status_bar.png", 't10');
    if (sbRes.result) {
        hideStatusBarTrix();
        sleepX(2500);
    }

    back();
    return false;
}

function selectTab(num) {
	//console.log("selectTab " + num);
	let point = profile["tab"+num];
	if (point != null)
		click(point.x, point.y + 50);
}

function carCanGo(img) {
    let carCanGo = imageFinder(img, './Images/Interface/', "drive.png", 'br40');
    if (carCanGo.result && !(checkPixel(img, profile.car_skip) || checkPixel(img, profile.need_upgrade)))     {
        //console.log("carCanGo yes");
        return true;
    } else {
        //console.log("carCanGo no");
        return false;
    }
    
}

function getCarStar(img)
{
    //console.log("getCarStar");
    let currStar = 0;

    if (checkPixel(img, profile.car_star_6))
        currStar = 6;
    else if (checkPixel(img, profile.car_star_5))
        currStar = 5;
    else if (checkPixel(img, profile.car_star_4))
        currStar = 4;
    else if (checkPixel(img, profile.car_star_3))
        currStar = 3;
    else if (checkPixel(img, profile.car_star_2))
        currStar = 2;
    else if (checkPixel(img, profile.car_star_1))
        currStar = 1;
    return currStar;
}

function getCarClass(img)
{
    let imgad = null;
    if (img != null)
        imgad = images.copy(img);
    else
        imgad = captureScreen();

    let currClass = null;

    let nextRes = imagesFinder(img, './Images/Garage/Classes/', 'tr25', 0.9);
    if (nextRes.result) {
        currClass = files.getNameWithoutExtension(nextRes.image_name);
        console.log("getCarClass: " + currClass);
    }

    if (imgad != null)
        imgad.recycle();

    return currClass;
}

function getLeagueCars(currentLeague, cars)
{
    if (currentLeague == 'legend'){
        return cars.legend;
    } else if (currentLeague == 'platinum'){
        return cars.platinum;
    } else if (currentLeague == 'gold'){
        return cars.gold;
    } else if (currentLeague == 'silver'){
        return cars.silver;
    } else if (currentLeague == 'bronze'){
        return cars.bronze;
    } else {
        return cars.bronze;
    }
}

function LeagueChecker(img, mpNum, pos, league)
{
    var pixel = profile["mp"+mpNum+"_league_marker_"+league];
    if (pixel == null)
        return false;
    
    let pxFind = { 
        x: (pixel.x + pos.x), 
        y: (pixel.y + pos.y), 
        color: pixel.color, 
        diff: pixel.diff
    };
    return checkPixel(img, pxFind);
}

function detectMPTopLeftCorner(mpNum, img)
{
    if (img == null)
        return null;

    var y = profile.mpScanLineY;
    var whiteLine = false;
    var blockCount = 0;
    for (let x = 0; x < profile.screen_width - 1; x++)
    {
        let pxFind = { x: x, y: y, color: "#ffffff", diff: 65 };
        var isWhitePixel = checkPixel(img, pxFind);

        if (!whiteLine && isWhitePixel)
        {
            blockCount++;
            whiteLine = true;
            console.log("block:" + blockCount + " x,y:" + x +"," + y);
            if (mpNum == blockCount)
                return { x: x, y: y };
        }

        if (whiteLine && !isWhitePixel)
            whiteLine = false;
    }

    return null;
}

// img: an already captured screen (the race loop passes its own frame to avoid a second capture)
function signClicker(filter, region, srcImg)
{
    let sFilter = filter;
    if (profile.avoid_sign_set)
        sFilter = sFilter +', '+ profile.avoid_sign_set;

    if (!sFilter)
        return false;

    let folder = './Images/TrafficSigns/';

    // race_route_region is [x, y, w, h], but imageFinder expects {x, y, width, height}; with the array it
    // silently searched the whole screen (~230ms per sign instead of ~20ms)
    if (Array.isArray(region))
        region = { x: region[0], y: region[1], width: region[2], height: region[3] };

    let list = sFilter.split(',');
    let len = list.length;
    if (len > 0) {
        let img = srcImg || captureScreen();

        if (!routeSignsPresent(img))
            return false;

        for(let i = 0; i < len; i++) {
            let fileName = list[i].trim()+'.png';
            let signRes = imageFinder(img, folder, fileName, region);
            if(signRes.result) {
                console.log(fileName);
                if (fileName.startsWith("!")) {
                    AvoidSignClick(signRes.position_center.x);     
                } else
                    clickPixel(signRes.position_center);
                return true;
            }
        }
        if (img != null && !srcImg)
            img.recycle();
    }
    return false
}

function float2int (value) {
    return value | 0;
}

function startTimer(timerName) {
    _core.timers.remove(timerName);
    _core.timers.put(timerName, new Date().getTime());
}

function elapsedSeconds(timerName) {
    return float2int((elapsed(timerName) / 1000));
}

function elapsed(timerName) {
    if (_core.timers.get(timerName) == null) {
        _core.timers.remove(timerName);
        _core.timers.put(timerName, new Date().getTime());
        return 0;
    }

    return (new Date().getTime() - _core.timers.get(timerName));
}

function getTrackPercentOcr(img) {
    let clip = images.clip(img, 400, 98, 68, 46);
    let gray = images.grayscale(clip);
    let scale = images.scale(gray, 3, 3, 'LANCZOS4');
    let trshd = images.threshold(scale, 150, 255, 'TOZERO');
    let final = images.interval(trshd, "#dddddd", 50)

    let result = ocr.detect(final);
    if (result) {
        let r = result.filter(o => o.confidence >= 0.6);
        if (r && r.length > 0) {
            let rObj = r[0];
            if (rObj && rObj.label) {
                text = rObj.label;  
                if (text != "") {
                    let num = parseInt(text.trim(), 10);
                    if (num)
                        return num;
                }
            }
        }
    }
    return -1;
}

function parseNavigation(nav)
{
    let res = [];
    if (nav != null)
    {
        for (let i = 0; i < nav.length; i++) {
            let navParams = nav[i].split('|');
            let prcParams = navParams[0].split('%').filter(i => i);
            let prcNum = parseInt(prcParams[0], 10);
            let prcDelta = 0;
            if (prcParams.length > 1) 
                prcDelta = parseInt(prcParams[1], 10);

            let actType = navParams[1];
            let cmd = { fire: false, type: actType, percent: prcNum, delta: prcDelta };

            if (actType == "drift" ||
                actType == "drift-flash" ||
                actType == "drift-perfect-nitro" ||
                actType == "drift-normal-nitro")
            {
                cmd.dur = parseInt(navParams[2], 10);
            }

            if (actType == "flash" ||
                actType == "360" ||
                actType == "360-flash")
            {
                if (navParams.length > 2) 
                    cmd.dur = parseInt(navParams[2], 10);
            }

            if (actType == "signs")
            {
                let newSigns = "";
                if (navParams.length >= 3)
                    newSigns = navParams[2];
                cmd.path = newSigns;
            }

            if (actType == "choose")
            {
                cmd.pos = navParams[2];
            }

            res.push(cmd);
        }
    }
    return res;
}

// Track percent from the race HUD ("DIST. NN%"). The font is italic and proportional, so the digits are
// not cut at fixed positions: every digit is a separate connected blob of light pixels left of the "%"
// sign, and each blob (aligned at its bounding box corner) is compared with the templates from prc-digits.js.
// Returns 0..100, or -1 when it can't be read.
// Note: runs in the race loop, keep it cheap - Rhino is slow with per-pixel JS code (hence var and row runs).
function getTrackPercentMatrix(img) {
    var p = profile.prc_digits;
    if (prcTemplates == null)
        prcTemplates = loadPercentTemplates();

    var blobs = findPercentBlobs(img, p);
    if (blobs.length == 0 || blobs.length > 3)
        return -1;
    var value = 0;
    for (var i = 0; i < blobs.length; i++) {
        var digit = classifyPercentBlob(blobs[i], p);
        if (digit < 0)
            return -1;
        value = value * 10 + digit;
    }
    return value <= 100 ? value : -1;
}

var prcTemplates = null;

function loadPercentTemplates() {
    var res = [];
    Object.keys(prcDigits.digits).forEach(function(digit) {
        prcDigits.digits[digit].forEach(function(sample) {
            var rows = [];
            var lit = 0;
            for (var y = 0; y < prcDigits.h; y++) {
                var r = y < sample.length ? rowToBits(sample[y]) : 0;
                rows.push(r);
                lit += bitCount(r);
            }
            res.push({ digit: parseInt(digit, 10), rows: rows, lit: lit });
        });
    });
    return res;
}

// "0110..." -> bitmask, bit x = column x
function rowToBits(row) {
    var v = 0;
    for (var x = 0; x < row.length; x++)
        if (row.charAt(x) == '1')
            v |= 1 << x;
    return v;
}

function bitCount(v) {
    v = v - ((v >>> 1) & 0x55555555);
    v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
    return (((v + (v >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24;
}

// Light blobs of the region sorted left to right, as bitmask rows relative to the bounding box corner.
// Pixels are read with one getPixels call; blobs are built from horizontal runs joined row to row
// (8-connected) with union-find.
function findPercentBlobs(img, p) {
    var w = p.w, h = p.h, light = 3 * p.light;
    var buf = java.lang.reflect.Array.newInstance(java.lang.Integer.TYPE, w * h);
    img.getBitmap().getPixels(buf, 0, w, p.x, p.y, w, h);

    var ry = [], rx0 = [], rx1 = [], parent = [];
    var prevStart = 0, prevEnd = 0;
    for (var y = 0; y < h; y++) {
        var rowStart = ry.length;
        var start = -1, base = y * w;
        for (var x = 0; x <= w; x++) {
            var lit = false;
            if (x < w) {
                var c = buf[base + x];
                lit = ((c >> 16) & 0xff) + ((c >> 8) & 0xff) + (c & 0xff) > light;
            }
            if (lit && start < 0) {
                start = x;
            } else if (!lit && start >= 0) {
                var id = ry.length;
                ry.push(y); rx0.push(start); rx1.push(x - 1); parent.push(id);
                for (var k = prevStart; k < prevEnd; k++)
                    if (start <= rx1[k] + 1 && x - 1 >= rx0[k] - 1)
                        unionRuns(parent, id, k);
                start = -1;
            }
        }
        prevStart = rowStart;
        prevEnd = ry.length;
    }

    var byRoot = {};
    var blobs = [];
    for (var i = 0; i < ry.length; i++) {
        var root = findRun(parent, i);
        var b = byRoot[root];
        if (b == null) {
            b = byRoot[root] = { x: rx0[i], y: ry[i], runs: [], count: 0 };
            blobs.push(b);
        }
        b.runs.push(i);
        b.count += rx1[i] - rx0[i] + 1;
        if (rx0[i] < b.x) b.x = rx0[i];
        if (ry[i] < b.y) b.y = ry[i];
    }

    var full = (1 << prcDigits.w) - 1;
    var res = [];
    for (var j = 0; j < blobs.length; j++) {
        var bl = blobs[j];
        if (bl.count < p.min_pixels)
            continue;
        var rows = [];
        for (var y2 = 0; y2 < prcDigits.h; y2++)
            rows.push(0);
        for (var n = 0; n < bl.runs.length; n++) {
            var r = bl.runs[n];
            var yy = ry[r] - bl.y, off = rx0[r] - bl.x, len = rx1[r] - rx0[r] + 1;
            if (yy < prcDigits.h && off < prcDigits.w)
                rows[yy] |= ((len >= 31 ? full : (1 << len) - 1) << off) & full;
        }
        var cnt = 0;
        for (var y3 = 0; y3 < prcDigits.h; y3++)
            cnt += bitCount(rows[y3]);
        res.push({ x: bl.x, rows: rows, lit: cnt });
    }
    res.sort(function(a, b) { return a.x - b.x; });
    return res;
}

function findRun(parent, i) {
    while (parent[i] != i) {
        parent[i] = parent[parent[i]];
        i = parent[i];
    }
    return i;
}

function unionRuns(parent, a, b) {
    var ra = findRun(parent, a), rb = findRun(parent, b);
    if (ra != rb)
        parent[ra] = rb;
}

// Best Jaccard similarity over all templates; -1 when nothing is similar enough
function classifyPercentBlob(blob, p) {
    var bestScore = 0;
    var bestDigit = -1;
    for (var t = 0; t < prcTemplates.length; t++) {
        var rows = prcTemplates[t].rows;
        var inter = 0;
        for (var y = 0; y < prcDigits.h; y++)
            inter += bitCount(blob.rows[y] & rows[y]);
        var union = blob.lit + prcTemplates[t].lit - inter;
        var score = union > 0 ? inter / union : 0;
        if (score > bestScore) {
            bestScore = score;
            bestDigit = prcTemplates[t].digit;
        }
    }
    return bestScore >= p.min_score ? bestDigit : -1;
}

function selectRouteNum(sPos) {
    //console.log('selectRouteNum ' + sPos);
    let rr = _core.profile.race_route_region;
    //let dx8 = rr[2]/8;
    let y = rr[1] + rr[3]/2;
    let cnt = parseInt(sPos[1], 10);
    let num = parseInt(sPos[0], 10);
    let x = getSignXPos(num, cnt);

    // switch (cnt) {
    //     case 4:
    //         x = rr[0] + (((num * 2) - 1) * dx8);
    //         break;

    //     case 3:
    //         x = rr[0] + ((num * 2) * dx8);
    //         break; 

    //     case 2:
    //         x = rr[0] + (((num * 2) + 1) * dx8);
    //         break;        
    // }
    //console.log("route sign press " + sPos + " (" + x + "," + y +")");
    press(x, y, 50);
}

function AvoidSignClick(x) {
    console.log("AvoidSignClick " + x);
    let rr = _core.profile.race_route_region;
    let dx8 = rr[2]/8;
    let y = rr[1] + rr[3]/2;

    let s12 = getSignXPos(1, 2);
    let s22 = getSignXPos(2, 2);
    
    if (near(s12, x)) {
        press(s22, y, 50);
        console.log("s12 >> s22");
        return;
    }

    if (near(s22, x)) {
        press(s12, y, 50);
        console.log("s22 >> s12");
        return;
    }

    let s13 = getSignXPos(1, 3);
    let s23 = getSignXPos(2, 3);
    let s33 = getSignXPos(3, 3);
    if (near(s13, x)) {
        press(s23, y, 50);
        console.log("s13 >> s23");
        return;
    }

    if (near(s33, x)) {
        press(s23, y, 50);
        console.log("s33 >> s23");
        return;
    }

    if (near(s23, x)) {
        press(s13, y, 50);
        console.log("s23 >> s13");
        return;
    }

    let s14 = getSignXPos(1, 4);
    let s44 = getSignXPos(4, 4);
    if (near(s14, x)) {
        press(s12, y, 50);
        console.log("s14 >> s12");
        return;
    }

    if (near(s44, x)) {
        press(s22, y, 50);
        console.log("s44 >> s22");
        return;
    }
}

function routeSignsPresent(img) {
    let pxFind = { 
        x: 0, 
        y: 280, 
        color: '#ffffff', 
        diff: 1
    };

    for (let cnt = 2; cnt <= 4; cnt++) {
        for (let num = 1; num <= cnt; num++) {
            if (cnt == 4 && (num == 2 || num == 3))
               continue; 
            pxFind.x = getSignXPos(num, cnt);
            let res = checkPixel(img, pxFind);
            if (res) {
                //log("routeSignsPresent " + num + " of " + cnt + " [" + pxFind.x + "," + pxFind.y + "]");
                return true;
            }
        }
    }

    return false;
}

function near(target, x) {
    if (!x)
        return false;

    let delta = 8;
    if (x >= target-delta && x <= target+delta)
        return true;

    return false;
}

function getSignXPos(num, cnt){
    let rr = _core.profile.race_route_region;
    let dx8 = rr[2]/8;
    let x = 0;

    switch (cnt) {
        case 4:
            x =  (rr[0] + (((num * 2) - 1) * dx8));
            break;

        case 3:
            x =  (rr[0] + ((num * 2) * dx8));
            break; 

        case 2:
            x =  (rr[0] + (((num * 2) + 1) * dx8));
            break;        
    }
    return ~~x;
}

function getCarHash(img) {
    let chr = _core.profile.car_hash_region;
    let final = images.clip(img, chr[0], chr[1], chr[2], chr[3]);
    let hash = $crypto.digest(images.toBase64(final), "MD5", { input: 'base64' });
    return hash;
}

const stat = [];
const skip = [
"A.png", 
"B.png", 
"C.png", 
"D.png", 
"S.png", 
"a_tokens.png", 
"c_tokens.png", 
"car_selection.png", 
"de_enter.png",
"fuel.png", 
"get_ready.png", 
"hunt.png", 
"miss_out.png",
"next_yellow.png", 
"ok_demote.jpg",
"ok_demoted@b50.png",
"ramp.png", 
"ramp_left.png", 
"ramp_right",
"rewards.png", 
]
function imgStat(pos) {
    if (!_core.saveStat || pos == null || !pos.result)
        return;

    if (skip.contains(pos.image_name))
        return;

    let d = new Date();
    let msg = Number(d) +"|"+ formatDate(d) +"|"+ pos.image_name +"|"+  pos.position_center.x +","+ pos.position_center.y;
    if (stat.length < 100) {
        stat.push(msg)
    } else {
        files.append("stat.txt", stat.join("\n")+"\n");
        stat = [];
    }
}
//------
function RestartWithTimeout(duration) {
    toastLog("Quit");
    KillA9();

    toastLog("sleep");
    waitX(duration);

    toastLog("Start");
    StartA9();
}

//------
function KillA9() 
{
    let appName = getAppName(profile.appId);
    log("Kill " + appName);
    openAppSetting(profile.appId);
    sleep(3500);

    // force stop
    click(1700, 700);
    sleep(1500);

    // ok
    click(1460, 712);
    sleep(2000);

    // home
    click(2270, 546);
    sleep(2000);
}
//------
function QuitA9() 
{
    if (goHome()) {
        //call exit game dialog
        back();
        sleep(1500);
        // yes
        click(1500, 800);
        sleep(5000);
        return true;
    } 
    return false;
}

//------
function StartA9() 
{
    let appName = getAppName(profile.appId);
    log("Start " + appName);
    launch(profile.appId);
}
//------
function hideStatusBarTrix() {
    swipe(2330, 900, 1700, 900, 900);
    sleep(300);
    click(2275, 762);
    sleep(1500);
    click(2275, 762);
    sleep(1500);
}

const toMS = ts => {
    let raw = ts.split(` `);
    const hms = `0h 0m 0s`.split(` `)
      .map(v => raw.find(t => t.slice(-1) === v.slice(-1)) || v);

    return hms.join(``)
      .match(/\d+/g)
      .reduce((acc, cur, idx) => 
        acc + cur * (Math.pow(60, (2 - idx))) * 1000, 0);
}

function msToTime(duration) {
  const portions = [];

  const msInHour = 1000 * 60 * 60;
  const hours = Math.trunc(duration / msInHour);
  if (hours > 0) {
    portions.push(hours + 'h');
    duration = duration - (hours * msInHour);
  }

  const msInMinute = 1000 * 60;
  const minutes = Math.trunc(duration / msInMinute);
  if (minutes > 0) {
    portions.push(minutes + 'm');
    duration = duration - (minutes * msInMinute);
  }

  const seconds = Math.trunc(duration / 1000);
  if (seconds > 0) {
    portions.push(seconds + 's');
  }

  return portions.join(' ');
}

function enable(fn) {
    var parts = fn.split("/");
    var name = parts.pop();
    files.rename(fn+"!", name);
}

function disable(fn) {
    var parts = fn.split("/");
    var name = parts.pop();
    files.rename(fn, name+"!");
}

function switchAppTo(appName) {
    switch(appName.toLowerCase()) {
        case "google":
            profile.appId = 'com.gameloft.android.ANMP.GloftA9HM';
            break;
        case "samsung":
            profile.appId = 'com.gameloft.android.SAMS.GloftA9SS';
            break;
        case "huawei":
            profile.appId = 'com.gameloft.android.HUAW.GloftA9HW.HUAWEI';
            break;
    }
}

// Special events are folders (shared as zip, see "aj se-import"): Images/SpecialEvents/<name>/ holds the
// images and event.json, which becomes profile.<name>
function loadEventProfiles() {
    let root = './Images/SpecialEvents/';
    if (!files.isDir(root))
        return;
    files.listDir(root).forEach(function(name) {
        let path = root + name + '/event.json';
        if (!files.isFile(path))
            return;
        try {
            profile[name] = parseEventProfile(JSON.parse(files.read(path)));
        } catch (e) {
            console.error('bad ' + path + ': ' + e);
        }
    });
}

// event.json may refer to presets ("auto_nitro": "PERFECT_NITRO") and navigations by name.
// "navigation" is one route for every stage (name or command array) or per stage:
// { "stage5": "BUENOS_AIRES_TO_THE_DOCKS", "stage6": ["5%|flash", ...] }
function parseEventProfile(cfg) {
    ['preset', 'auto_nitro', 'auto_drift'].forEach(function(key) {
        if (typeof cfg[key] === 'string' && presets[cfg[key]] != null)
            cfg[key] = presets[cfg[key]];
    });
    let nav = cfg.navigation;
    if (nav != null && typeof nav === 'object' && !Array.isArray(nav)) {
        cfg.stage_navigation = {};
        Object.keys(nav).forEach(function(stage) {
            cfg.stage_navigation[stage] = typeof nav[stage] === 'string' ? resolveNavigation(nav[stage]) : nav[stage];
        });
        cfg.navigation = cfg.stage_navigation[cfg.stage] || null;
    } else if (typeof nav === 'string') {
        cfg.navigation = resolveNavigation(nav);
    }
    return cfg;
}

// Switches an event to another stage ("stage5"), with that stage's route when event.json has per-stage routes
_core.SetEventStage = function(eventName, stage) {
    let cfg = profile[eventName];
    cfg.stage = stage;
    if (cfg.stage_navigation)
        cfg.navigation = cfg.stage_navigation[stage] || null;
}

// navigation name -> route (the one place to change when the navigations get split into modules):
// "KEY" = Navs/navigations.js, "file/KEY" = Navs/file.js (e.g. "nav-se-ultima/ULTIMA_STAGE_5")
function resolveNavigation(name) {
    let route = null;
    try {
        let slash = name.indexOf('/');
        let module = slash < 0 ? navigations : require('./Navs/' + name.substring(0, slash) + '.js');
        route = module[slash < 0 ? name : name.substring(slash + 1)];
    } catch (e) {
        console.error('navigation "' + name + '": ' + e);
    }
    if (route == null)
        console.error('navigation "' + name + '" not found');
    return route || null;
}

function fixOrientationBug(pos, width, height) {
    //console.log('wrong XY: '+ pos.x + ', ' + pos.y);
    let k = width/height;
    let newWidth = height/k;
    let pad = (width-newWidth)/2;
    let newX = (pos.x-pad)*k;
    let newY = pos.y*k;
    let newPos = { x: newX, y: newY };
    //console.log('right XY: '+ newPos.x + ', ' + newPos.y);
    return newPos;
}

function padTo2Digits(num) {
  return num.toString().padStart(2, '0');
}

function formatDate(date) {
  return (
    [
      padTo2Digits(date.getMonth() + 1),
      padTo2Digits(date.getDate()),
      date.getFullYear(),
    ].join('.') +
    ' ' +
    [
      padTo2Digits(date.getHours()),
      padTo2Digits(date.getMinutes()),
      padTo2Digits(date.getSeconds()),
    ].join(':')
  );
}

Array.prototype.contains = function(element){
    return this.indexOf(element) > -1;
};