const cloud = require('wx-server-sdk');
cloud.init({ env: line-dog-menu-d3gmzmqtc9f23ce26 });

exports.main = async (event) => {
  try {
    const result = await cloud.openapi.ocr.printedText({
      imgUrl: event.imgUrl
    });
    // 将识别出的文字拼接成字符串
    const text = result.items.map(item => item.text).join('\n');
    return { code: 0, text };
  } catch (err) {
    return { code: -1, errMsg: err.message };
  }
};