const { test } = require('node:test')
const assert = require('node:assert/strict')
const reads = require('../../../../src/sam/02-after/00-get-app-apex/reads')

const stackname = 'arc-test-stack'
const stage = 'staging'

function fakeAws ({ distributions = [] } = {}) {
  const calls = { listDistributions: 0 }
  const aws = {
    calls,
    cloudformation: {
      DescribeStacks: async () => ({
        Stacks: [ { Outputs: [
          { OutputKey: 'API', OutputValue: `https://abc123.execute-api.us-west-2.amazonaws.com/${stage}` },
          { OutputKey: 'BucketURL', OutputValue: `http://bucket-name.s3-website-us-west-2.amazonaws.com/${stage}` },
        ] } ],
      }),
    },
    cloudfront: {
      ListDistributions: async () => {
        calls.listDistributions++
        return {
          DistributionList: {
            Items: distributions.map(origin => ({
              Id: `ID-${origin}`,
              DomainName: `${origin}.cloudfront.net`,
              Status: 'Deployed',
              Enabled: true,
              Origins: { Items: [ { DomainName: origin } ] },
            })),
          },
        }
      },
    },
  }
  return aws
}

function run (params) {
  return new Promise((resolve, reject) => {
    reads(params, (err, result) => err ? reject(err) : resolve(result))
  })
}

test('reads does not call CloudFront when @cdn is unset', async () => {
  const aws = fakeAws({ distributions: [ 'abc123.execute-api.us-west-2.amazonaws.com' ] })
  const result = await run({ aws, stackname, stage, cdn: undefined })
  assert.equal(aws.calls.listDistributions, 0, 'ListDistributions was not called')
  assert.equal(result.s3, false, 'no S3 distribution is matched')
  assert.equal(result.apigateway, false, 'no API Gateway distribution is matched')
  assert.equal(result.apiDomain, 'abc123.execute-api.us-west-2.amazonaws.com', 'stack outputs are still read')
})

test('reads calls CloudFront when @cdn is set', async () => {
  const aws = fakeAws({ distributions: [ 'abc123.execute-api.us-west-2.amazonaws.com' ] })
  const result = await run({ aws, stackname, stage, cdn: [ true ] })
  assert.equal(aws.calls.listDistributions, 1, 'ListDistributions was called once')
  assert.equal(result.apigateway.id, 'ID-abc123.execute-api.us-west-2.amazonaws.com', 'matching distribution is found')
})
