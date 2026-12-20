// Run after npm run build with @playwright/test on NODE_PATH. No real API traffic.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require("@playwright/test");
const user = { maNv: "worker", tenNv: "Test", vaiTro: "TBP" };
let maintenance = false;
let runId = "run-01", failUpload = false, uploadCount = 0, submitted = null;
const sample = () => ({
  user, counts: {}, permissions: {isBoss:true, canTech:true, canManage:true},
  stats: {machineCounts:{total:1, printing:1}, projects:[], factoryFileTotals:{}, totalsKg:{}},
  machines: maintenance ? [{id:"A01",tenMay:"Máy A01",qrCode:"A01",cum:"Cụm A",status:"Bảo trì",
    totalRuns:1,errorRuns:0,recentRuns:[],activeRuns:[],openError:{id:"repair-01",isMaintenance:true,trangThaiXuLy:"Chờ sửa"}
  }] : [{id:"A01",tenMay:"Máy A01",qrCode:"A01",cum:"Cụm A",status:"Đang in",
    totalRuns:1,errorRuns:0,recentRuns:[],activeRuns:[{
      id:runId,duAn:"Test",tenFile:"model",cumChiTiet:"X",maNv:user.maNv,tenMay:"Máy A01"
    }]}],
  fetchedAt: new Date().toISOString()
});
const server = http.createServer(async (req,res) => {
  const url = new URL(req.url, "http://localhost").pathname;
  const json = (data, status=200) => {
    res.writeHead(status, {"Content-Type":"application/json","Cache-Control":"no-store"});
    res.end(JSON.stringify(data));
  };
  if (url === "/api/auth/me") return json({user});
  if (url === "/api/factory") return json(sample());
  if (url === "/api/upload-image" || url === "/api/print/error") {
    let body = "";
    for await (const part of req) body += part;
    const data = JSON.parse(body);
    if (url === "/api/print/error") {
      submitted = data;
      return json({ok:true});
    }
    uploadCount++;
    assert.match(data.dataUrl, /^data:image\/jpeg;base64,/);
    assert.ok(data.dataUrl.length <= 49000);
    return failUpload ? json({error:"Mất mạng thử nghiệm"},503) : json({url:"/api/image/TEST"});
  }
  if (url === "/api/image/TEST") {
    res.writeHead(200,{"Content-Type":"image/svg+xml"});
    return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"/>');
  }
  if (url === "/" || /^\/_next\/static\/[a-zA-Z0-9_./-]+\.(js|css)$/.test(url)) {
    const file = path.resolve(".next",url === "/" ? "server/app/index.html" : url.slice(7));
    if (file.startsWith(path.resolve(".next")+path.sep) && fs.existsSync(file)) {
      res.writeHead(200, {"Content-Type":url === "/" ? "text/html; charset=utf-8" : url.endsWith("js") ? "text/javascript" : "text/css"});
      return fs.createReadStream(file).pipe(res);
    }
  }
  res.writeHead(404); res.end();
});

async function check() {
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
  const url = "http://127.0.0.1:"+server.address().port+"/?machine=A01";
  if (process.argv.includes("--serve")) {
    console.log(url);
    setTimeout(()=>server.close(),120000);
    await new Promise(resolve=>server.once("close",resolve));
    return;
  }
  const browser = await chromium.launch({args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]});
  const page = await browser.newPage({viewport:{width:390,height:780}, hasTouch:true, isMobile:true});
  const errors = [];
  page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(5500);
  const button = name => page.getByRole("button",{name,exact:true}).first();
  const open = async()=>{await page.goto(url); await button("Báo lỗi in").waitFor()};
  const grams = page.getByPlaceholder("VD: 150").first();
  try {
    await open();
    await button("Báo lỗi in").click();
    await grams.fill("153");
    await button("Chụp ảnh").click();
    const dialog = page.locator("dialog");
    const shutter = dialog.locator("button").last();
    await page.waitForFunction(()=>document.querySelector("video")?.videoWidth>0);
    await page.evaluate(()=>window.tracks = document.querySelector("video").srcObject.getTracks());
    await shutter.click();
    await page.getByText("Đã tải ảnh lên",{exact:false}).first().waitFor();
    assert.ok(await page.evaluate(()=>window.tracks.every(t=>t.readyState==="ended")));
    assert.equal(uploadCount,1);
    assert.equal(await page.locator("input[capture]").count(),0);
    console.log("PASS direct capture, JPEG limit and camera release");
    await page.reload();
    await page.getByText("Mở máy →").click();
    await grams.waitFor();
    assert.equal(await grams.inputValue(),"153");
    await button("Xóa ảnh").waitFor();
    assert.ok(!await page.evaluate(()=>JSON.stringify(sessionStorage).includes("data:image")));
    runId="other"; await open();
    runId="run-01"; user.maNv="other"; await open();
    user.maNv="worker"; await page.goto(url);
    await grams.waitFor();
    assert.equal(await grams.inputValue(),"153");
    console.log("PASS reload, employee and run isolation");
    await button("Xóa ảnh").click();
    await page.evaluate(()=>Object.defineProperty(navigator.mediaDevices,"getUserMedia",{
      value:async()=>{throw new DOMException("Denied","NotAllowedError")}, configurable:true
    }));
    await button("Chụp ảnh").click();
    await page.getByText("Hãy cho phép truy cập",{exact:false}).waitFor();
    await button("Đóng").click();
    failUpload = true;
    const img = await page.evaluate(()=>{
      const c=document.createElement("canvas");c.width=4000;c.height=3000;
      c.getContext("2d").fillRect(0,0,4000,3000);
      return c.toDataURL("image/jpeg").split(",")[1];
    });
    await page.locator('input[type=file][accept="image/*"]').first().setInputFiles({
      name:"test.jpg", mimeType:"image/jpeg", buffer:Buffer.from(img,"base64")
    });
    await button("Tải lại ảnh vừa chụp").waitFor();
    failUpload=false;
    await button("Tải lại ảnh vừa chụp").click();
    await button("Xóa ảnh").waitFor();
    assert.equal(uploadCount,3);
    console.log("PASS permission denied, 12 MP gallery and retry");
    await button("Lỗi do máy").click();
    const form=page.locator("form").filter({has:grams});
    await form.locator("input[type=text]").first().fill("Đầu phun bị kẹt nhựa");
    await form.getByRole("button",{name:/^Cắt/}).first().click();
    await form.locator("input[type=number]").last().fill("51");
    await form.locator('button[type=submit]').click();
    await page.waitForFunction(()=>!Object.keys(sessionStorage).some(k=>k.includes("run-01")));
    assert.equal(submitted.anhMau,"/api/image/TEST");
    assert.equal(submitted.runId,"run-01");
    await open();
    assert.deepEqual(errors,[]);
    console.log("PASS mock submission and clear draft");
    await button("In xong & Cân").click();
    await button("Chụp ảnh").click();
    await page.waitForFunction(()=>document.querySelector("video")?.videoWidth>0);
    await page.evaluate(()=>{
      window.tracks = document.querySelector("video").srcObject.getTracks();
      window.dispatchEvent(new Event("pagehide"));
    });
    await dialog.waitFor({ state:"detached" });
    assert.ok(await page.evaluate(()=>window.tracks.every(t=>t.readyState==="ended")));
    await page.evaluate(()=>{
      Object.defineProperty(navigator.mediaDevices,"getUserMedia",{
        configurable:true, value:()=>new Promise(resolve=>{window.grantLate=()=>resolve({
          getTracks:()=>[{stop:()=>window.stopped=true}]
        })})
      });
    });
    await button("Chụp ảnh").click();
    await button("Đóng").click();
    await page.evaluate(()=>window.grantLate());
    await page.waitForFunction(()=>window.stopped);
    assert.equal(uploadCount,3);
    console.log("PASS release on pagehide and delayed camera permission");
    maintenance = true;
    await page.goto(url);
    const repair = page.getByPlaceholder(/Biện pháp sửa chữa/);
    await repair.fill("Thay đầu phun mới");
    await button("Chụp ảnh").click();
    await page.waitForFunction(()=>document.querySelector("video")?.videoWidth>0);
    await shutter.click();
    await button("Xóa ảnh").waitFor();
    await page.goto(url);
    await button("Xóa ảnh").waitFor();
    assert.equal(await repair.inputValue(),"Thay đầu phun mới");
    page.once("dialog", d=>d.accept());
    await button("Xóa nháp").click();
    await button("Chụp ảnh").waitFor();
    assert.equal(await repair.inputValue(),"");
    assert.deepEqual(errors,[]);
    console.log("PASS maintenance capture, restore and discard");
  } catch(e) {
    console.log(errors, (await page.locator("body").innerText()).slice(-760));
    throw e;
  } finally { await browser.close(); }
}
check().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
