const cloud = require('wx-server-sdk');
cloud.init({ env: 'line-dog-menu-d3gmzmqtc9f23ce26' }); // 👈 加上单引号或双引号

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext();
  return {
    openid: wxContext.OPENID
  };
};