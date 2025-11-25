/**
 * CloudFront Function to block access via default cloudfront.net domain
 *
 * This function checks the Host header and returns 403 Forbidden
 * if the request is made to the default CloudFront domain (*.cloudfront.net).
 *
 * Usage: Attach this function to CloudFront Distribution behaviors
 * with FunctionEventType.VIEWER_REQUEST
 */

export const blockDefaultDomainCode = `
function handler(event) {
    var request = event.request;
    var host = request.headers.host.value;

    if (host.includes('cloudfront.net')) {
        return {
            statusCode: 403,
            statusDescription: 'Forbidden',
            body: {
                encoding: 'text',
                data: '<html><head><title>403 | Forbidden</title></head><body style="margin:0;font-family:system-ui;height:100vh;display:flex;align-items:center;justify-content:center"><div><h1 style="display:inline-block;margin:0 20px 0 0;padding-right:23px;font-size:24px;font-weight:500;border-right:1px solid rgba(0,0,0,.3)">403</h1><h2 style="display:inline-block;font-size:14px;font-weight:400;margin:0">This page could not be found.</h2></div></body></html>'
            }
        };
    }

    return request;
}
`;
