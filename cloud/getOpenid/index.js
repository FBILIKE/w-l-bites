const cloud = require('wx-server-sdk');
cloud.init({ env: line-dog-menu-d3gmzmqtc9f23ce26 });

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext();
  return {
    openid: wxContext.OPENID
  };
};